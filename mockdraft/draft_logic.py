"""How the computer picks, how picks are labeled, and how drafts are graded."""

import random

import expert_signal

from config import (NEED_BONUS, RANDOMNESS, LOOK_AHEAD, VALUE_MIN_MARGIN, VALUE_MARGIN_RATE,
                    FRANCHISE_QB, QB_PENALTY, stack_penalty, TRADE_UP_PREMIUM,
                    CPU_TRADE_WINDOW, CPU_TRADE_GAP, CPU_TRADE_MAX, CPU_TRADE_ODDS, CPU_TRADE_PICKS, CPU_TRADE_NO1_ODDS)

LABEL_POINTS = {"STEAL": 3, "Value": 2, "Fair": 1, "Reach": 0}


def cpu_pick(team, available, round_no=1, pick_number=1):
    """Pick the player with the best score: lower is better.
    Score = big-board rank (blended with where expert mocks take him) - need bonus
            - a team-fit bonus when expert mocks send him to this team (round 1) + a little randomness
            + a penalty for a position the team already drafted, and for a QB when it has a franchise QB."""
    candidates = sorted(available, key=lambda p: expert_signal.value(p.rank, p.name))[:LOOK_AHEAD]

    def score(p):
        bonus = 0
        if p.position in team.needs:
            idx = team.needs.index(p.position)
            bonus = NEED_BONUS[idx] if idx < len(NEED_BONUS) else 1
        swing = max(RANDOMNESS, p.rank * 0.4)    # deeper players get bigger swings
        if round_no == 1:                        # expert mocks only cover round 1
            bonus += expert_signal.fit(p.name, team.name)
        extra = stack_penalty(p.position, sum(1 for q in team.picks if q.position == p.position), pick_number)
        if p.position == "QB" and team.name in FRANCHISE_QB:
            extra += QB_PENALTY.get(round_no, 25)
        return expert_signal.value(p.rank, p.name) - bonus + extra + random.uniform(-swing, swing)

    return min(candidates, key=score)


def cpu_trade_up(pick, order, by_name, available, chart, user_teams, done):
    """A computer team picking soon after `pick` sees a player it loves sliding and trades up to get him.
    Returns (new_team, package, player) or None. `done` counts trade-ups so far in each round.
    The same rules run in docs/app.js, so the website's mocks trade the same way."""
    if pick.round > 2 or done.get(pick.round, 0) >= CPU_TRADE_MAX.get(pick.round, 0) or pick.team in user_teams:
        return None
    owner = by_name[pick.team]
    def deal(later, p):
        from trades import build_package
        team = by_name[later.team]
        rest = [x for x in order if x.team == team.name and x.number > later.number]
        extra, extra_total = build_package(rest, chart[pick.number] * TRADE_UP_PREMIUM - chart[later.number], chart)
        package, total = [later] + extra, chart[later.number] + extra_total
        if total < chart[pick.number] * TRADE_UP_PREMIUM or len(package) > CPU_TRADE_PICKS:
            return None
        done[pick.round] = done.get(pick.round, 0) + 1
        done.setdefault("teams", set()).update({team.name, pick.team})
        return team.name, package, p
    if pick.number == 1 and random.random() < CPU_TRADE_NO1_ODDS:
        # the #1 pick: a QB-needy team in the top 10 jumps up for the best QB
        qb = next((p for p in sorted(available, key=lambda p: expert_signal.value(p.rank, p.name))[:8] if p.position == "QB"), None)
        seen1 = set()
        for later in order if qb else []:
            if later.number <= 1 or later.team in seen1:
                continue
            if later.number > 1 + CPU_TRADE_WINDOW:
                break
            seen1.add(later.team)
            t = by_name[later.team]
            if later.team in user_teams or later.team == pick.team or later.team in FRANCHISE_QB or "QB" not in t.needs[:3]:
                continue
            got = deal(later, qb)
            if got:
                return got
    best = sorted(available, key=lambda p: expert_signal.value(p.rank, p.name))[:3]
    seen = set()                                           # each team only with its very next pick
    for later in order:
        if later.number <= pick.number or later.team in user_teams or later.team == pick.team or later.team in done.get("teams", ()) or pick.team in done.get("teams", ()):
            continue
        if later.number > pick.number + CPU_TRADE_WINDOW:
            break
        if later.team in seen:
            continue
        seen.add(later.team)
        if later.number - pick.number < 2:
            continue                                       # nobody trades up one spot
        team = by_name[later.team]
        for p in best:
            if later.number - expert_signal.value(p.rank, p.name) < CPU_TRADE_GAP:
                continue                                   # he'd probably still be there
            if owner.needs[:1] == [p.position]:
                continue                                   # the team on the clock wants him too
            if p.position == "QB":
                if team.name in FRANCHISE_QB or "QB" not in team.needs[:3]:
                    continue
                odds = CPU_TRADE_ODDS["QB"]
            elif p.position in team.needs[:2]:
                odds = CPU_TRADE_ODDS[team.needs.index(p.position)]
            else:
                continue
            if random.random() >= odds:
                continue
            # they always give up their next pick (that's the one they're moving up from), plus whatever else it takes
            from trades import build_package
            rest = [x for x in order if x.team == team.name and x.number > later.number]
            extra, extra_total = build_package(rest, chart[pick.number] * TRADE_UP_PREMIUM - chart[later.number], chart)
            package, total = [later] + extra, chart[later.number] + extra_total
            if total < chart[pick.number] * TRADE_UP_PREMIUM or len(package) > CPU_TRADE_PICKS:
                continue
            done[pick.round] = done.get(pick.round, 0) + 1
            done.setdefault("teams", set()).update({team.name, pick.team})
            return team.name, package, p
    return None


def value_label(pick_number, rank):
    diff = pick_number - rank                                              # positive = player fell to you
    margin = max(VALUE_MIN_MARGIN, round(pick_number * VALUE_MARGIN_RATE))  # later picks get a bigger cushion
    if diff >= margin * 2:
        return "STEAL"
    elif diff >= margin:
        return "Value"
    elif diff > -margin:
        return "Fair"
    else:
        return "Reach"


def average(scores):
    return sum(scores) / len(scores)


def show_grades(teams, user_teams):
    # Grade on a curve: rank teams by average points per pick, best first
    graded = [t for t in teams if t.scores]
    graded.sort(key=lambda t: average(t.scores), reverse=True)

    grades = {}
    for i, t in enumerate(graded):
        spot = i / len(graded)        # 0.0 = best team, close to 1.0 = worst
        if spot < 0.20:
            grades[t.name] = "A"
        elif spot < 0.45:
            grades[t.name] = "B"
        elif spot < 0.75:
            grades[t.name] = "C"
        elif spot < 0.92:
            grades[t.name] = "D"
        else:
            grades[t.name] = "F"

    print("\n========== DRAFT GRADES ==========")
    for t in graded:
        if t.name in user_teams:
            print(f"  YOUR GRADE: {t.name}  {grades[t.name]}  ({average(t.scores):.2f} points per pick)\n")
    for t in graded:
        marker = "  <-- you" if t.name in user_teams else ""
        print(f"  {grades[t.name]}  {t.name:<24} {average(t.scores):.2f}  ({len(t.scores)} picks){marker}")
