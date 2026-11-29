"""Issue #114: students sent to the catch-up session (« rattrapage »).

The account stays active and every attempt or submission is kept. The student leaves the project teams, the surprise
draw, the defence slots, the project reminders and the class statistics, and appears apart, with a « Rattrapage » badge,
in « Ma classe », « Résultats » and the grade exports.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.auth import AuthContext, require_teacher_csrf
from app.database import get_db
from app.models import AuditEvent, CatchupStudent, ProjectInvitation, ProjectMember
from app.teacher_dashboard import class_students, owned_class

router = APIRouter(prefix="/api/v1/teacher", tags=["teacher-dashboard"])


def catchup_ids(db: Session, cohort_id: int) -> set[int]:
    return set(db.scalars(select(CatchupStudent.user_id).where(CatchupStudent.cohort_id == cohort_id)))


def is_catchup(db: Session, cohort_id: int, user_id: int) -> bool:
    return db.get(CatchupStudent, (cohort_id, user_id)) is not None


def _student(db: Session, auth: AuthContext, assignment_id: int, user_id: int):
    assignment, _, cohort = owned_class(db, auth, assignment_id)
    if user_id not in {s.id for s in class_students(db, cohort.id)}:
        raise HTTPException(status_code=404, detail="student not found")
    return assignment, cohort


def _audit(db: Session, auth: AuthContext, action: str, assignment_id: int, user_id: int) -> None:
    db.add(AuditEvent(actor_id=auth.user.id, action=action, resource_type="assignment", resource_id=assignment_id,
                      details={"user_id": user_id}))


@router.post("/classes/{assignment_id}/students/{user_id}/catchup")
def mark_catchup(assignment_id: int, user_id: int, auth: AuthContext = Depends(require_teacher_csrf), db: Session = Depends(get_db)) -> dict:
    """Send a student to the catch-up session: out of the project team, the draw and pending invitations."""
    from app.project import drop_draw_entry

    assignment, cohort = _student(db, auth, assignment_id, user_id)
    if is_catchup(db, cohort.id, user_id):
        return {"catchup": True, "changed": False}
    db.add(CatchupStudent(cohort_id=cohort.id, user_id=user_id, created_by=auth.user.id))
    member = db.scalar(select(ProjectMember).where(ProjectMember.cohort_id == cohort.id, ProjectMember.user_id == user_id))
    left_team = member.team_id if member else None
    if member:
        db.delete(member)
    db.execute(delete(ProjectInvitation).where(ProjectInvitation.user_id == user_id, ProjectInvitation.status == "pending"))
    drop_draw_entry(db, cohort.id, user_id)
    _audit(db, auth, "class.catchup_mark", assignment.id, user_id)
    db.commit()
    return {"catchup": True, "changed": True, "left_team": left_team}


@router.delete("/classes/{assignment_id}/students/{user_id}/catchup")
def unmark_catchup(assignment_id: int, user_id: int, auth: AuthContext = Depends(require_teacher_csrf), db: Session = Depends(get_db)) -> dict:
    """Back to the class: the student is counted again (without a team; the teacher places them if needed)."""
    assignment, cohort = _student(db, auth, assignment_id, user_id)
    row = db.get(CatchupStudent, (cohort.id, user_id))
    if row is None:
        return {"catchup": False, "changed": False}
    db.delete(row)
    _audit(db, auth, "class.catchup_unmark", assignment.id, user_id)
    db.commit()
    return {"catchup": False, "changed": True}
