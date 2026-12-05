from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.routes import admin, auth, listings, markets, tools, trade
from app.core.config import get_settings
from app.db.database import get_db


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        description="SIH26132 - Strengthening Market Linkages and Price Discovery for Farmers",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Ensure local DB & upload directory exist
    get_db()
    upload_dir = Path(settings.local_upload_dir)
    upload_dir.mkdir(parents=True, exist_ok=True)
    app.mount("/uploads", StaticFiles(directory=str(upload_dir)), name="uploads")

    prefix = settings.api_prefix
    app.include_router(auth.router, prefix=prefix)
    app.include_router(listings.router, prefix=prefix)
    app.include_router(markets.router, prefix=prefix)
    app.include_router(tools.router, prefix=prefix)
    app.include_router(trade.router, prefix=prefix)
    app.include_router(admin.router, prefix=prefix)

    @app.get("/health")
    def health_check():
        return {
            "status": "ok",
            "app": settings.app_name,
            "data_backend_mode": settings.data_backend_mode,
            "supabase_configured": settings.supabase_configured,
            "agmarknet_configured": settings.agmarknet_configured,
        }

    return app


app = create_app()
