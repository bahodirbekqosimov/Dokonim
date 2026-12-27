"""Starts the Dokonim API."""
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.openapi.docs import get_swagger_ui_html
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from app.core.cache import cache
from app.core.config import settings
from app.core.errors import register_error_handlers
from app.core.logs import register_request_log, setup_logging
from app.routers import admin, auth, baskets, customers, money, public, reports, sales, shop, stock, sync
from app.routers.deps import Db

ROUTERS = [auth.router, shop.router, customers.router, sales.router,
           stock.router, sync.router, money.router, reports.router,
           baskets.router, public.router, admin.router]


def create_app() -> FastAPI:
    """Build the application with all addresses, error answers and logs."""
    setup_logging()
    app = FastAPI(title="Dokonim API", version="0.1.0", docs_url=None)
    register_error_handlers(app)
    register_request_log(app)
    app.add_middleware(CORSMiddleware, allow_origins=settings.frontend_origins,
                       allow_methods=["*"], allow_headers=["Authorization", "Content-Type"])
    for router in ROUTERS:
        app.include_router(router, prefix="/api")

    static_dir = Path(__file__).resolve().parent / "static"
    app.mount("/api/docs-assets", StaticFiles(directory=static_dir), name="docs-assets")

    @app.get("/docs", include_in_schema=False)
    def swagger_docs():
        """Serve Swagger UI from local assets without external CDN dependencies."""
        return get_swagger_ui_html(
            openapi_url="/openapi.json",
            title="Dokonim API - Swagger UI",
            swagger_js_url="/api/docs-assets/swagger-ui-bundle.js",
            swagger_css_url="/api/docs-assets/swagger-ui.css",
        )

    @app.get("/api/health", tags=["service"])
    def health(db: Db):
        """Check that the database and Redis answer."""
        db.execute(text("SELECT 1"))
        cache.ping()
        return {"ok": True}

    return app


app = create_app()
