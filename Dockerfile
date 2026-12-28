# The recipe for HabiTrack's image. Each line adds a layer on top of the last.
FROM python:3.12-slim
WORKDIR /app

# Installed before the code is copied in, so changing the code doesn't
# mean installing everything again.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt "gunicorn>=23,<24"

COPY app.py .
COPY habitrack habitrack
COPY public public

# Don't run as root.
USER nobody

EXPOSE 8000
# Create any missing tables, then start the server.
CMD ["sh", "-c", "flask init-db && exec gunicorn --bind 0.0.0.0:8000 --workers 2 app:app"]
