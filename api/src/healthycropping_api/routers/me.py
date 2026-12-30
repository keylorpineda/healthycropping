"""Authenticated identity and account deletion for the caller."""

import time
from typing import Final

from fastapi import APIRouter, Request, Response

from healthycropping_api.auth import AuthenticatedUser, CurrentUser
from healthycropping_api.errors import ApiError
from healthycropping_api.rate_limit import ACCOUNT_DELETE_LIMIT, RateLimitedUser, limiter
from healthycropping_api.schemas import AccountDeleteResponse, ErrorResponse, UserResponse
from healthycropping_api.services.account import AccountEraser

RECENT_LOGIN_MAX_AGE_SECONDS: Final = 300

router = APIRouter(tags=["account"], responses={401: {"model": ErrorResponse}})


def _require_recent_login(user: AuthenticatedUser) -> None:
    if user.auth_time is None or (int(time.time()) - user.auth_time) > RECENT_LOGIN_MAX_AGE_SECONDS:
        raise ApiError(
            403,
            "recent_login_required",
            "A recent sign-in is required to delete your account.",
        )


@router.get("/me")
def read_me(user: CurrentUser) -> UserResponse:
    return UserResponse(uid=user.uid, email=user.email, sign_in_provider=user.sign_in_provider)


@router.delete(
    "/me",
    responses={
        403: {"model": ErrorResponse},
        429: {"model": ErrorResponse},
        503: {"model": AccountDeleteResponse},
    },
)
@limiter.limit(ACCOUNT_DELETE_LIMIT)
def delete_me(
    user: RateLimitedUser,
    request: Request,
    response: Response,
) -> AccountDeleteResponse:
    """Erase the authenticated user's photos, Firestore documents, and Firebase Auth account."""
    _require_recent_login(user)
    eraser: AccountEraser = request.app.state.account_eraser
    result = eraser.erase(user.uid)
    if not result.completed:
        response.status_code = 503
    return AccountDeleteResponse(
        status=result.status,
        erased=list(result.erased),
        pending=list(result.pending),
    )
