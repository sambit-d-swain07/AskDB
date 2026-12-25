from fastapi import FastAPI

from app.auth.router import auth_router, users_router
from app.chat.router import chat_router
from app.history.router import history_router, terms_router

app = FastAPI(title="AskDB API")

app.include_router(auth_router)
app.include_router(users_router)
app.include_router(chat_router)
app.include_router(history_router)
app.include_router(terms_router)


@app.get("/api/health")
def health_check():
    return {"status": "ok"}
