from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from sqlalchemy.orm import Session
from typing import List

from app.core.database import SessionLocal
from app.models import task_models
from app.schemas import task_schemas
from app.core import security

router = APIRouter()

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/login")

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, security.SECRET_KEY, algorithms=[security.ALGORITHM])
        username: str = payload.get("sub")
        if username is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception
        
    user = db.query(task_models.User).filter(task_models.User.username == username).first()
    if user is None:
        raise credentials_exception
    return user

router = APIRouter()

# Dependency
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

# --- Projects ---
@router.post("/projects/", response_model=task_schemas.ProjectResponse)
def create_project(project: task_schemas.ProjectCreate, db: Session = Depends(get_db), current_user: task_models.User = Depends(get_current_user)):
    db_project = task_models.Project(**project.model_dump(exclude={"user_id"}), user_id=current_user.id)
    db.add(db_project)
    db.commit()
    db.refresh(db_project)
    return db_project

@router.get("/projects/", response_model=List[task_schemas.ProjectResponse])
def read_projects(skip: int = 0, limit: int = 100, db: Session = Depends(get_db), current_user: task_models.User = Depends(get_current_user)):
    projects = db.query(task_models.Project).filter(task_models.Project.user_id == current_user.id).offset(skip).limit(limit).all()
    return projects

@router.delete("/projects/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(project_id: int, db: Session = Depends(get_db), current_user: task_models.User = Depends(get_current_user)):
    db_project = db.query(task_models.Project).filter(task_models.Project.id == project_id, task_models.Project.user_id == current_user.id).first()
    if db_project is None:
        raise HTTPException(status_code=404, detail="Project not found")
    
    db.delete(db_project)
    db.commit()
    return None

# --- Tasks ---
@router.post("/tasks/", response_model=task_schemas.TaskResponse)
def create_task(task: task_schemas.TaskCreate, db: Session = Depends(get_db), current_user: task_models.User = Depends(get_current_user)):
    # Verify the project belongs to the user
    project = db.query(task_models.Project).filter(task_models.Project.id == task.project_id, task_models.Project.user_id == current_user.id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found or you don't have access")

    db_task = task_models.Task(**task.model_dump(exclude={"user_id"}), user_id=current_user.id)
    db.add(db_task)
    db.commit()
    db.refresh(db_task)
    return db_task

@router.get("/tasks/", response_model=List[task_schemas.TaskResponse])
def read_tasks(skip: int = 0, limit: int = 100, db: Session = Depends(get_db), current_user: task_models.User = Depends(get_current_user)):
    tasks = db.query(task_models.Task).filter(task_models.Task.user_id == current_user.id).offset(skip).limit(limit).all()
    return tasks

@router.get("/tasks/{task_id}", response_model=task_schemas.TaskResponse)
def read_task(task_id: int, db: Session = Depends(get_db), current_user: task_models.User = Depends(get_current_user)):
    db_task = db.query(task_models.Task).filter(task_models.Task.id == task_id, task_models.Task.user_id == current_user.id).first()
    if db_task is None:
        raise HTTPException(status_code=404, detail="Task not found")
    return db_task

@router.put("/tasks/{task_id}", response_model=task_schemas.TaskResponse)
def update_task(task_id: int, task: task_schemas.TaskUpdate, db: Session = Depends(get_db), current_user: task_models.User = Depends(get_current_user)):
    db_task = db.query(task_models.Task).filter(task_models.Task.id == task_id, task_models.Task.user_id == current_user.id).first()
    if db_task is None:
        raise HTTPException(status_code=404, detail="Task not found")
    
    if task.project_id:
        project = db.query(task_models.Project).filter(task_models.Project.id == task.project_id, task_models.Project.user_id == current_user.id).first()
        if not project:
            raise HTTPException(status_code=404, detail="Project not found or you don't have access")
    
    update_data = task.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_task, key, value)
        
    db.commit()
    db.refresh(db_task)
    return db_task

@router.delete("/tasks/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(task_id: int, db: Session = Depends(get_db), current_user: task_models.User = Depends(get_current_user)):
    db_task = db.query(task_models.Task).filter(task_models.Task.id == task_id, task_models.Task.user_id == current_user.id).first()
    if db_task is None:
        raise HTTPException(status_code=404, detail="Task not found")
    
    db.delete(db_task)
    db.commit()
    return None
