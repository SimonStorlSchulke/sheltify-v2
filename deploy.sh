#!/usr/bin/env bash
# Deploys sheltify. Run from the repository root.
#
#   ./deploy.sh                    everything (same as "all")
#   ./deploy.sh admin              only the admin UI
#   ./deploy.sh backend clients    several parts at once
#
# Parts:
#   admin    build the admin UI and copy it to /var/www/sheltify/admin
#   backend  build the backend and restart it in the screen session "sheltify-backend"
#   clients  update the dependencies of the client sites (the sites themselves are built
#            by the backend via "Seite bauen")
#   landing  build the landing page and copy it to /var/www/sheltify/landing
#   bot      install the WhatsApp bot and restart it in the screen session "sheltify-whatsapp-bot"
#            (skipped until whatsapp-bot/.env exists)
#   all      all of the above
#
# admin and clients also rebuild the shared packages article-renderer and sheltify-lib.

usage() {
  sed -n '2,18p' "$0" | sed 's/^# \{0,1\}//'
}

fail() {
  echo "Deploy failed: $1" >&2
  exit 1
}

# --- which parts --------------------------------------------------------------

DEPLOY_ADMIN=false
DEPLOY_BACKEND=false
DEPLOY_CLIENTS=false
DEPLOY_LANDING=false
DEPLOY_BOT=false

[ $# -eq 0 ] && set -- all

for part in "$@"; do
  case "$part" in
    admin)   DEPLOY_ADMIN=true ;;
    backend) DEPLOY_BACKEND=true ;;
    clients) DEPLOY_CLIENTS=true ;;
    landing) DEPLOY_LANDING=true ;;
    bot)     DEPLOY_BOT=true ;;
    all)     DEPLOY_ADMIN=true; DEPLOY_BACKEND=true; DEPLOY_CLIENTS=true; DEPLOY_LANDING=true; DEPLOY_BOT=true ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown part: $part" >&2; usage >&2; exit 1 ;;
  esac
done

echo "Deploying: $( $DEPLOY_ADMIN && printf 'admin ' )$( $DEPLOY_BACKEND && printf 'backend ' )$( $DEPLOY_CLIENTS && printf 'clients ' )$( $DEPLOY_LANDING && printf 'landing ' )$( $DEPLOY_BOT && printf 'bot' )"

# --- update the code ------------------------------------------------------------

git reset --hard origin/main || fail "git reset"
git pull || fail "git pull"

# --- node (the backend needs it to build the client sites) ----------------------

if $DEPLOY_ADMIN || $DEPLOY_CLIENTS || $DEPLOY_LANDING || $DEPLOY_BACKEND || $DEPLOY_BOT; then
  # nvm is a shell function - load it when the script runs in a fresh shell
  if ! command -v nvm >/dev/null 2>&1; then
    export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
    [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
  fi
  nvm use 24 || fail "nvm use 24"
fi

if $DEPLOY_ADMIN || $DEPLOY_CLIENTS; then
  # shared packages used by the admin and the client sites
  npm run --prefix ./article-renderer build || fail "article-renderer build"
  tsc -p sheltify-lib || fail "sheltify-lib build"
fi

if $DEPLOY_ADMIN; then
  npm i --prefix ./sheltify-admin || fail "admin npm install"
  # build first, so a failing build leaves the deployed admin untouched
  npm run --prefix ./sheltify-admin build-prod || fail "admin build"
  sudo rm -rf /var/www/sheltify/admin
  sudo mkdir /var/www/sheltify/admin
  sudo cp -r ./sheltify-admin/dist/browser/* /var/www/sheltify/admin
  sudo cp ./sheltify-admin/.htaccess /var/www/sheltify/admin
  echo "Admin deployed."
fi

if $DEPLOY_CLIENTS; then
  npm i --prefix ./clients || fail "clients npm install"
  echo "Client dependencies updated - rebuild the sites with \"Seite bauen\" to publish changes."
fi

if $DEPLOY_LANDING; then
  npm ci --prefix ./landing || fail "landing npm ci"
  # build first, so a failing build leaves the deployed landing page untouched
  npm run --prefix ./landing build || fail "landing build"
  sudo rm -rf /var/www/sheltify/landing
  sudo mkdir -p /var/www/sheltify/landing || fail "creating /var/www/sheltify/landing"
  sudo cp -r ./landing/dist/. /var/www/sheltify/landing || fail "copying the landing page"
  echo "Landing page deployed."
fi

# --- backend ----------------------------------------------------------------------

if $DEPLOY_BACKEND; then
  # Rebuild and restart the backend, which runs in the screen session "sheltify-backend".
  # Build first, so a failing build leaves the running backend untouched.
  BACKEND_DIR="$(pwd)/sheltify-backend"
  (cd "$BACKEND_DIR" && go build .) || fail "backend build - running backend was not restarted"

  if ! screen -list | grep -q "\.sheltify-backend\b"; then
    screen -dmS sheltify-backend
    sleep 1
  fi
  screen -S sheltify-backend -X stuff $'\003'  # Ctrl+C stops the running backend
  sleep 2
  # "Seite bauen" runs npm with the PATH of the backend, and the shell in the screen session may have an older node
  NODE_BIN_DIR="$(dirname "$(command -v node)")"
  screen -S sheltify-backend -X stuff "cd \"$BACKEND_DIR\" && PATH=\"$NODE_BIN_DIR:\$PATH\" ./sheltify-backend"$'\n'
  echo "Backend built and restarted in screen 'sheltify-backend'."
fi

# --- WhatsApp bot -----------------------------------------------------------------

if $DEPLOY_BOT; then
  # The bot runs in the screen session "sheltify-whatsapp-bot". It reads its configuration
  # and WhatsApp login from whatsapp-bot/.env and whatsapp-bot/data, which the deploy keeps.
  BOT_DIR="$(pwd)/whatsapp-bot"
  BOT_SCREEN=sheltify-whatsapp-bot
  if [ ! -f "$BOT_DIR/.env" ]; then
    echo "WhatsApp bot skipped: $BOT_DIR/.env is missing (see whatsapp-bot/README.md)."
  else
    npm ci --prefix "$BOT_DIR" || fail "bot npm ci - running bot was not restarted"

    if ! screen -list | grep -q "\.$BOT_SCREEN\b"; then
      screen -dmS "$BOT_SCREEN"
      sleep 1
    fi
    # Ctrl+C lets the bot finish running uploads and add waiting image sections before it exits
    screen -S "$BOT_SCREEN" -X stuff $'\003'
    BOT_PROCESS="--env-file-if-exists=.env src/main.ts"
    for _ in $(seq 60); do
      pgrep -f -- "$BOT_PROCESS" >/dev/null || break
      sleep 1
    done
    if pgrep -f -- "$BOT_PROCESS" >/dev/null; then
      screen -S "$BOT_SCREEN" -X stuff $'\003'  # a second Ctrl+C exits at once
      sleep 2
    fi
    # the shell in the screen session may not have node 24 on its PATH
    NODE_BIN_DIR="$(dirname "$(command -v node)")"
    screen -S "$BOT_SCREEN" -X stuff "cd \"$BOT_DIR\" && PATH=\"$NODE_BIN_DIR:\$PATH\" npm start"$'\n'
    echo "WhatsApp bot restarted in screen '$BOT_SCREEN'."
    # Baileys stores the own account as "me" once the QR code is scanned
    if ! grep -qs '"me"' "$BOT_DIR/data/auth/creds.json"; then
      echo "Not linked to WhatsApp yet: scan the QR code in \"screen -r $BOT_SCREEN\" (leave with Ctrl+A, D)."
    fi
  fi
fi

echo "Done."
