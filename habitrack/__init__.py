import os

from flask import Flask, abort, g, jsonify, redirect, render_template, request, url_for
from werkzeug.exceptions import HTTPException

from . import auth, db, habits, progress


def create_app(test_config=None):
    # Vercel serves everything in public/ itself, so the CSS and JavaScript live there.
    app = Flask(__name__, static_folder="../public/static", static_url_path="/static")
    app.config.update(
        # Vercel names the variable after the Neon database, so it has a prefix there.
        DATABASE_URL=os.environ.get("DATABASE_URL") or os.environ.get("HABITRACK_DB_DATABASE_URL"),
        SECRET_KEY=os.environ.get("SECRET_KEY"),  # signs the login cookies
        MAX_CONTENT_LENGTH=16 * 1024,
        SESSION_COOKIE_SAMESITE="Lax",
        SESSION_COOKIE_SECURE="VERCEL" in os.environ,  # HTTPS only once it's online
    )
    app.config.update(test_config or {})
    for name in ("DATABASE_URL", "SECRET_KEY"):
        if not app.config[name]:
            raise RuntimeError(f"Set {name}. See .env.example.")

    app.teardown_appcontext(db.close_db)
    app.before_request(auth.load_user)
    app.register_blueprint(auth.bp)
    app.register_blueprint(habits.bp)
    app.register_blueprint(progress.bp)
    app.cli.add_command(db.init_db)

    @app.before_request
    def json_only():
        # Other sites can submit forms to this one but can't send JSON to it,
        # so this blocks forged requests.
        if request.path.startswith("/api/") and request.method != "GET" and not request.is_json:
            abort(415, "Send JSON.")

    @app.errorhandler(HTTPException)
    def json_errors(error):
        if request.path.startswith("/api/"):
            return jsonify(error=error.description), error.code
        return error

    @app.get("/")
    def home():
        if g.user:
            return redirect(url_for("board"))
        return render_template("home.html")

    @app.get("/habits")
    def board():
        if not g.user:
            return redirect(url_for("home"))
        return render_template("board.html")

    @app.get("/progress")
    def progress_page():
        if not g.user:
            return redirect(url_for("home"))
        return render_template("progress.html")

    return app
