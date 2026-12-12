"""Private object storage for immutable, signed CORE artifacts."""
from functools import cache
from hmac import compare_digest
import os
import re
from urllib.parse import urlsplit

MAX_ENVELOPE = 32 * 1024 * 1024


@cache
def store():
    import boto3
    from botocore.config import Config

    endpoint = os.getenv("MEHMAAN_ARTIFACT_S3_ENDPOINT") or None
    if endpoint:
        url = urlsplit(endpoint)
        if (url.scheme != "https" or not url.hostname or url.username or url.password
                or url.path not in ("", "/") or url.query or url.fragment):
            raise ValueError("Artifact object storage requires an HTTPS endpoint")
    bucket = os.environ["MEHMAAN_ARTIFACT_S3_BUCKET"]
    prefix = os.environ["MEHMAAN_ARTIFACT_S3_PREFIX"]
    if not re.fullmatch(r"[a-zA-Z0-9_-]+(?:/[a-zA-Z0-9_-]+)*", prefix):
        raise ValueError("Invalid artifact storage prefix")
    client = boto3.client("s3", endpoint_url=endpoint, region_name=os.environ["AWS_DEFAULT_REGION"],
                          config=Config(connect_timeout=3, read_timeout=5,
                                        retries={"total_max_attempts": 2},
                                        request_checksum_calculation="when_required",
                                        response_checksum_validation="when_required"))
    return client, bucket, prefix


def read(key):
    from botocore.exceptions import BotoCoreError, ClientError

    client, bucket, prefix = store()
    try:
        result = client.get_object(Bucket=bucket, Key=prefix + "/" + key.as_posix())
        with result["Body"] as stream:
            if result["ContentLength"] > MAX_ENVELOPE:
                raise ValueError("Artifact exceeds the storage size limit")
            data = stream.read(MAX_ENVELOPE + 1)
        if len(data) != result["ContentLength"]:
            raise ValueError("Incomplete artifact download")
        return data
    except (BotoCoreError, ClientError):
        raise OSError("Private artifact download failed") from None


def publish(key, envelope):
    from botocore.exceptions import BotoCoreError, ClientError

    if len(envelope) > MAX_ENVELOPE:
        raise ValueError("Artifact exceeds the storage size limit")
    client, bucket, prefix = store()
    try:
        client.put_object(Bucket=bucket, Key=prefix + "/" + key.as_posix(), Body=envelope,
                          ContentType="application/octet-stream", IfNoneMatch="*")
    except ClientError as error:
        if error.response.get("ResponseMetadata", {}).get("HTTPStatusCode") != 412:
            raise OSError("Private artifact publication failed") from None
        if not compare_digest(read(key), envelope):
            raise ValueError("Immutable artifact already exists with different bytes") from None
    except BotoCoreError:
        raise OSError("Private artifact publication failed") from None
