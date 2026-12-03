from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.core.config import settings
from app.core.database import Base, SessionLocal, engine
from app.routers import admin, auth, cart, orders, products, users, wishlist
from app.services.seed_service import seed_initial_data


logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("smartcart")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Ensure directories exist
    settings.upload_path
    settings.invoice_path

    # Ensure schema exists and seed sample data safely on startup
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_initial_data(db)
        logger.info("SmartCart database initialized and seeded.")
    finally:
        db.close()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    description="SmartCart — Personalized Smart E-Commerce Platform API",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=r"https://smartcart-web.*\.onrender\.com",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve uploaded product images
app.mount("/uploads", StaticFiles(directory=str(settings.upload_path)), name="uploads")

# Register API routers
api_prefix = settings.API_V1_PREFIX
app.include_router(auth.router, prefix=api_prefix)
app.include_router(users.router, prefix=api_prefix)
app.include_router(products.router, prefix=api_prefix)
app.include_router(wishlist.router, prefix=api_prefix)
app.include_router(cart.router, prefix=api_prefix)
app.include_router(orders.router, prefix=api_prefix)
app.include_router(admin.router, prefix=api_prefix)


@app.get("/health")
def health_check():
    return {"status": "healthy", "app": settings.APP_NAME, "environment": settings.ENVIRONMENT}
