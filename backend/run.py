# Uvicorn server configuration
import os

import uvicorn

if __name__ == "__main__":
    # Reload on changes in app/ is for development only (docker-compose.dev.yml sets RELOAD)
    reload = os.getenv("RELOAD", "").lower() in ("1", "true", "yes")
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=8000,
        reload=reload,
        reload_dirs=["./app"] if reload else None,
    )
