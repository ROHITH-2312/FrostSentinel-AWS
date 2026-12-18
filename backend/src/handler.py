import json
import os

def lambda_handler(event, context):
    # API Gateway calls this function whenever someone visits GET /health
    return {
        "statusCode": 200,
        "headers": {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
        },
        "body": json.dumps({
            "status": "ok",
            "message": "WinterShift API is live on AWS!",
            "tables": {
                "guards": os.environ.get("GUARDS_TABLE"),
                "posts": os.environ.get("POSTS_TABLE"),
                "shifts": os.environ.get("SHIFTS_TABLE"),
                "forecasts": os.environ.get("FORECASTS_TABLE"),
            },
        }),
    }