"""One PostgreSQL connection per request."""
import click
import psycopg
from flask import current_app, g
from flask.cli import with_appcontext
from psycopg.rows import dict_row


def get_db():
    if "db" not in g:
        g.db = psycopg.connect(
            current_app.config["DATABASE_URL"],
            autocommit=True,         # each statement saves itself unless it's in a transaction()
            row_factory=dict_row,    # rows come back as {"name": "Gym", ...}
            prepare_threshold=None,  # hosted databases that pool connections need this off
        )
    return g.db


def close_db(_error=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()


@click.command("init-db")
@with_appcontext
def init_db():
    """Create any tables that don't exist yet. Safe to run again."""
    with current_app.open_resource("schema.sql") as f:
        get_db().execute(f.read())
    click.echo("Database is ready.")
