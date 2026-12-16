# Dockerfile for FastAPI backend
FROM python:3.11-alpine

RUN apk upgrade --no-cache

WORKDIR /app

COPY requirements.txt .
# The app doesn't need the packaging tools at runtime, and Trivy reports CVEs in them and their vendored packages
RUN pip install --no-cache-dir -r requirements.txt \
    && pip uninstall -y --root-user-action=ignore setuptools wheel pip

COPY . .

EXPOSE 8000

CMD ["python", "run.py"]
