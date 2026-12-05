FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
ENV UT_DATA_DIR=/data PORT=8000
VOLUME /data
EXPOSE 8000
CMD gunicorn -w 2 --threads 8 -t 3600 -b 0.0.0.0:$PORT app:app
