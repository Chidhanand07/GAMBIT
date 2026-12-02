# The one definition of the engine's runtime (ENGINE-BUILD): Python, the
# dependencies and Stockfish. Render builds this file (see /render.yaml); run it
# locally with:
#   docker build -t gambit-engine chess-engine
#   docker run --rm -p 8001:8001 --env-file chess-engine/.env gambit-engine
FROM python:3.11-slim

WORKDIR /app

# Memory (ADR 0016): glibc keeps one malloc arena per thread by default, and FastAPI runs
# sync routes on a thread pool, so RSS creeps up with fragmentation; two arenas cap that.
# numpy's BLAS must not start a thread (and buffers) per core of the host.
ENV MALLOC_ARENA_MAX=2 \
    PYTHONUNBUFFERED=1 \
    OPENBLAS_NUM_THREADS=1 \
    OMP_NUM_THREADS=1

# Stockfish comes from Debian and is installed here and nowhere else. Debian puts
# the binary in /usr/games, which is not on PATH, so STOCKFISH_PATH names it; the
# build fails if the binary is not there rather than shipping an engine without one.
ENV STOCKFISH_PATH=/usr/games/stockfish
RUN apt-get update \
    && apt-get install -y --no-install-recommends stockfish \
    && rm -rf /var/lib/apt/lists/* \
    && test -x "$STOCKFISH_PATH"

COPY requirements.txt .

RUN pip install --no-cache-dir -r requirements.txt

# Includes style_model.npz (the MAVERICK weights, numpy export; the torch checkpoint
# style_model.pt is excluded by .dockerignore). If it is ever left out, set
# MAVERICK_MODEL_URL + MAVERICK_MODEL_SHA256 and the engine downloads and verifies
# it at startup (services/model_store.py).
COPY . .

EXPOSE 8001

# Render assigns the port through $PORT; 8001 is the local default. One worker, no
# reload: a second worker would load a second copy of everything (ADR 0016).
CMD ["sh", "-c", "exec uvicorn main:app --host 0.0.0.0 --port ${PORT:-8001} --workers 1"]
