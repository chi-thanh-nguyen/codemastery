# Test-only, non-forwarding mailbox. No production image imports this fixture.
FROM python:3.12-bookworm@sha256:4209fae09a3e20afd863e528bfddc235da5fd5977983e1996cd54cc9a72e6267
COPY sink.py /sink.py
COPY proof.py /proof.py
COPY capacity.py /capacity.py
USER 65534:65534
EXPOSE 587 8025
ENTRYPOINT ["python3", "/sink.py"]
