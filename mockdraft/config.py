"""Settings you can tweak. Change a number, save, and run a new mock."""

# Data files
TEAMS_FILE = "teams.csv"
PLAYERS_FILE = "players.csv"
ORDER_FILE = "draft_order.csv"
CHART_FILE = "trade_chart.csv"
RESULTS_FOLDER = "mocks"

# How the computer drafts
NEED_BONUS = [8, 6, 4, 3, 2]   # bonus (in "rank spots") for top need, 2nd need, ...
RANDOMNESS = 5                  # max random swing in rank spots; higher = wilder drafts
LOOK_AHEAD = 15                 # CPU only considers this many best-available players

# Teams with an established starting QB: no QB in rounds 1-3, and rarely a backup later.
# Update this list when a team's QB situation changes (it's also in docs/app.js as FRANCHISE_QB).
FRANCHISE_QB = {
    "Baltimore Ravens",
    "Buffalo Bills",
    "Carolina Panthers",
    "Chicago Bears",
    "Cincinnati Bengals",
    "Dallas Cowboys",
    "Denver Broncos",
    "Detroit Lions",
    "Green Bay Packers",
    "Houston Texans",
    "Jacksonville Jaguars",
    "Kansas City Chiefs",
    "Las Vegas Raiders",          # Fernando Mendoza (2026 #1 pick, the starter)
    "Los Angeles Chargers",
    "New England Patriots",
    "New York Giants",
    "Philadelphia Eagles",
    "San Francisco 49ers",
    "Tennessee Titans",
    "Washington Commanders",
}
QB_PENALTY = {1: 1000, 2: 1000, 3: 1000, 4: 60, 5: 60, 6: 25, 7: 25}   # by round, in rank spots

def stack_penalty(position, already, pick_number):
    """penalty (in rank spots) for taking another player at a position the team already drafted"""
    if not already:
        return 0
    return (10 + 0.3 * pick_number) * already * (4 if position == "QB" else 1)

# Pick value labels
VALUE_MIN_MARGIN = 3            # cushion (in spots) for early picks
VALUE_MARGIN_RATE = 0.12        # cushion for later picks, as a share of the pick number

# Trades
TRADE_UP_PREMIUM = 1.05         # moving up costs 5% more than the pick is worth
TRADE_WINDOW = 15               # teams within this many picks of you make offers

# ---------- computer teams trading with each other (same numbers in docs/app.js) ----------
CPU_TRADE_WINDOW = 10           # a team picking within this many picks after the one on the clock can move up
CPU_TRADE_GAP = 5               # ...if the player it wants is valued at least this many spots better than its own pick
CPU_TRADE_MAX = {1: 4, 2: 2}    # most trade-ups per draft in each round (none after round 2)
CPU_TRADE_PICKS = 3             # a trade-up package is at most this many picks, and a team trades up once per draft
CPU_TRADE_ODDS = {"QB": 0.25, 0: 0.05, 1: 0.025}
CPU_TRADE_NO1_ODDS = 0.35      # when the #1 team picks on its own, the chance a QB-needy team in the top 10 trades up to #1 for a QB   # chance per chance: a QB-needy team for a QB, or for its top need / 2nd need


# Players who said they are going back to school: kept off the 2027 board even if a big-board export still lists them.
RETURNED = {
    "Quincy Rhodes Jr.": "2026-12-29: staying at Arkansas for 2027",
    "DJ Vonnahme": "2026-12-22: staying at Iowa for 2027",
    "Zach Lutmer": "2026-12-25: staying at Iowa for 2027",
    "Kade Pieper": "2026-12-25: staying at Iowa for 2027",
    "Nico Iamaleava": "2026-12-22: staying at UCLA for 2027",
    "Jayden Jackson": "2026-12-19: staying at Oklahoma for 2027",
    "Suntarine Perkins": "2026-12-18: staying at Ole Miss for 2027",
    "Aidan Chiles": "2026-12-17: staying at Northwestern for 2027",
    "Benjamin Brahmer": "2026-11-17: staying at Penn State for 2027",
    "LaNorris Sellers": "2026-12-14: staying at South Carolina for 2027",
    "Julian Sayin": "2026-12-13: staying at Ohio State for 2027",
    "Dante Moore": "2026-12-14: staying at Oregon for 2027",
}
