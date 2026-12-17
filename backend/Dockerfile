# Dockerfile for FastAPI backend
FROM python:3.11-alpine

RUN apk upgrade --no-cache

WORKDIR /app

COPY requirements.txt .
# The app doesn't need the packaging tools at runtime, and Trivy reports CVEs in them and their vendored packages
RUN pip install --no-cache-dir -r requirements.txt \
    && pip uninstall -y --root-user-action=ignore setuptools wheel pip

COPY . .

# The process may only write uploads. A new `uploads` volume takes over this owner
RUN adduser -D -H -u 10001 app && chown -R app:app public
USER app

EXPOSE 8000

CMD ["python", "run.py"]
