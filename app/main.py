from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from app.core.database import engine, Base
from app.models import task_models
from app.api import endpoints
from app.api import auth

# Create tables
Base.metadata.create_all(bind=engine)

app = FastAPI(title="TaskFlow")

# CORS middleware configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include API router with a prefix so it doesn't conflict with the static files
app.include_router(auth.router, prefix="/api")
app.include_router(endpoints.router, prefix="/api")

@app.get("/api")
def read_root():
    return {"message": "Welcome to TaskFlow API!"}

# Mount the static files directory at the root
app.mount("/", StaticFiles(directory="frontend", html=True), name="frontend")
