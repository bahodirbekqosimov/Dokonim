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
from app.routers import (admin, auth, baskets, customers, money, public, reports, sales, shop,
                         stock, sync)
from app.routers.deps import Db

STATIC_FOLDER = Path(__file__).resolve().parent / "static"
ROUTERS = [auth.router, shop.router, customers.router, sales.router,
           stock.router, sync.router, money.router, reports.router,
           baskets.router, public.router, admin.router]


def add_docs_page(app: FastAPI) -> None:
    """Add the /docs page. Its files are in app/static, so it opens without internet."""
    app.mount("/api/docs-assets", StaticFiles(directory=STATIC_FOLDER), name="docs-assets")

    @app.get("/docs", include_in_schema=False)
    def docs_page():
        """A list of all addresses that can be tried in the browser."""
        return get_swagger_ui_html(
            openapi_url="/openapi.json", title="Dokonim API",
            swagger_js_url="/api/docs-assets/swagger-ui-bundle.js",
            swagger_css_url="/api/docs-assets/swagger-ui.css",
            # An empty icon. By default the browser would ask another site for it.
            swagger_favicon_url="data:,")


def create_app() -> FastAPI:
    """Build the application with all addresses, error answers and logs."""
    setup_logging()
    # The two standard pages load their files from other sites, so both are off.
    app = FastAPI(title="Dokonim API", version="0.1.0", docs_url=None, redoc_url=None)
    register_error_handlers(app)
    register_request_log(app)
    # The website calls the API from the browser of the visitor, not through its own server. So every
    # visitor has their own address, and wrong PINs of one do not lock the others (services/lockout.py).
    # This layer is added last, so it also marks the error answers. The browser remembers it for 2 hours.
    app.add_middleware(CORSMiddleware, allow_origins=settings.frontend_origins, max_age=7200,
                       allow_methods=["*"], allow_headers=["Authorization", "Content-Type"])
    for router in ROUTERS:
        app.include_router(router, prefix="/api")
    add_docs_page(app)

    @app.get("/api/health", tags=["service"])
    def health(db: Db):
        """Check that the database and Redis answer."""
        db.execute(text("SELECT 1"))
        cache.ping()
        return {"ok": True}

    return app


app = create_app()
