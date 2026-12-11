ACCOUNT_PORTAL = "https://broadwaypixels.com/account"
PASSWORD_RESET = ACCOUNT_PORTAL + "#reset-password"
DELETION_FORM = "/contact#account-deletion"

def build_account_help(out, shell, index):
    """Keep the original account guide bookmark working."""
    docs = out / "docs"
    docs.mkdir(parents=True, exist_ok=True)

    # Keep older bookmarks useful without hosting a second account page.
    (docs / "account.html").write_text(
        f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Account Portal</title>'
        f'<meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url={ACCOUNT_PORTAL}">'
        f'</head><body><a href="{ACCOUNT_PORTAL}">Account Portal</a></body></html>'
    )
