"""FastAPI application factory. Run with `uvicorn healthycropping_api.main:app`."""

from typing import Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from firebase_admin import firestore

from healthycropping_api import __version__
from healthycropping_api.auth import FirebaseTokenVerifier, TokenVerifier
from healthycropping_api.config import Settings
from healthycropping_api.errors import register_error_handlers
from healthycropping_api.firebase import get_firebase_app
from healthycropping_api.rag.explain import ExplanationService
from healthycropping_api.rate_limit import register_rate_limiting
from healthycropping_api.routers import (
    explanations,
    farms,
    health,
    me,
    ndvi,
    plots,
    scans,
    uploads,
    weather,
    weather_risk,
)
from healthycropping_api.services.account import (
    AccountEraser,
    AuthUserDeleter,
    CloudinaryPhotoDeleter,
    FirebaseAuthUserDeleter,
    PhotoDeleter,
)
from healthycropping_api.services.ndvi import EarthEngineNdviProvider, NdviProvider
from healthycropping_api.services.ndvi_cache import DailyQuota
from healthycropping_api.services.weather import WeatherService
from healthycropping_api.store import DocumentStore, FirestoreDocumentStore


def _firestore_store(project_id: str | None) -> DocumentStore:
    def client_factory() -> Any:
        return firestore.client(get_firebase_app(project_id))

    return FirestoreDocumentStore(client_factory)


def _photo_deleter(settings: Settings) -> PhotoDeleter | None:
    """Cloudinary photo deleter, or None when Cloudinary is not configured."""
    if (
        not settings.cloudinary_cloud_name
        or not settings.cloudinary_api_key
        or not settings.cloudinary_api_secret
    ):
        return None
    return CloudinaryPhotoDeleter(
        settings.cloudinary_cloud_name,
        settings.cloudinary_api_key,
        settings.cloudinary_api_secret,
    )


def _explanation_service(settings: Settings) -> ExplanationService | None:
    """Gemini-backed service, or None (endpoint answers 503) when not configured."""
    if not settings.gemini_api_key or not settings.gemini_model:
        return None
    from healthycropping_api.rag.gemini import GeminiExplanationModel

    return ExplanationService(
        explanations.index_loader(settings),
        GeminiExplanationModel(settings.gemini_api_key, settings.gemini_model),
    )


def _ndvi_provider(settings: Settings) -> NdviProvider | None:
    """Earth Engine provider, or None (endpoint answers 503) when not configured."""
    if not settings.earthengine_project:
        return None
    return EarthEngineNdviProvider(settings.earthengine_project, settings.earthengine_credentials)


def create_app(
    settings: Settings | None = None,
    token_verifier: TokenVerifier | None = None,
    document_store: DocumentStore | None = None,
    explanation_service: ExplanationService | None = None,
    weather_service: WeatherService | None = None,
    ndvi_provider: NdviProvider | None = None,
    ndvi_quota: DailyQuota | None = None,
    photo_deleter: PhotoDeleter | None = None,
    auth_user_deleter: AuthUserDeleter | None = None,
) -> FastAPI:
    settings = settings or Settings.from_env()
    app = FastAPI(title="HealthyCropping API", version=__version__)
    resolved_store = document_store or _firestore_store(settings.firebase_project_id)
    resolved_photo_deleter = (
        photo_deleter if photo_deleter is not None else _photo_deleter(settings)
    )
    resolved_auth_deleter = auth_user_deleter or FirebaseAuthUserDeleter(
        settings.firebase_project_id
    )
    app.state.settings = settings
    app.state.token_verifier = token_verifier or FirebaseTokenVerifier(settings.firebase_project_id)
    app.state.document_store = resolved_store
    app.state.account_eraser = AccountEraser(
        store=resolved_store,
        photo_deleter=resolved_photo_deleter,
        auth_deleter=resolved_auth_deleter,
    )
    app.state.explanation_service = explanation_service or _explanation_service(settings)
    app.state.weather_service = weather_service or WeatherService()
    app.state.ndvi_provider = ndvi_provider or _ndvi_provider(settings)
    app.state.ndvi_quota = ndvi_quota or DailyQuota()

    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
    )
    register_error_handlers(app)
    register_rate_limiting(app)

    app.include_router(health.router)
    app.include_router(me.router)
    app.include_router(farms.router)
    app.include_router(plots.router)
    app.include_router(scans.router)
    app.include_router(uploads.router)
    app.include_router(explanations.router)
    app.include_router(weather.router)
    app.include_router(weather_risk.router)
    app.include_router(ndvi.router)
    return app


app = create_app()
