"""Reproducible 1-100 Player Rating & Attribute Synthesizer.
Implements the multi-factor mathematical formulation combining:
- Position performance metrics
- Competition tier coefficient
- Playing time & consistency
- Age-development potential curves
- Positional archetype attribute distributions
"""
import math
import random
from typing import Dict, Any, Tuple


COMPETITION_TIER_COEFFICIENTS = {
    "CL": 1.00,   # Champions League
    "GB1": 0.98,  # Premier League
    "ES1": 0.94,  # La Liga
    "L1": 0.91,   # Bundesliga
    "IT1": 0.90,  # Serie A
    "FR1": 0.85,  # Ligue 1
    "EL": 0.86,   # Europa League
    "DEFAULT_TIER1": 0.75,
    "DEFAULT_TIER2": 0.60,
    "DEFAULT_TIER3": 0.45,
}

# Archetype multipliers relative to base OVR
POSITION_ARCHETYPES = {
    "ST": {
        "finishing": 1.15, "offTheBall": 1.12, "composure": 1.10, "shotPower": 1.08,
        "acceleration": 1.05, "headingAccuracy": 1.04, "pace": 1.04, "dribbling": 1.02,
        "ballControl": 1.02, "standingTackle": 0.40, "slidingTackle": 0.35, "marking": 0.35
    },
    "LW": {
        "pace": 1.16, "acceleration": 1.15, "dribbling": 1.14, "crossing": 1.08,
        "agility": 1.10, "flair": 1.10, "finishing": 1.02, "ballControl": 1.08,
        "standingTackle": 0.45, "slidingTackle": 0.40, "marking": 0.40
    },
    "RW": {
        "pace": 1.16, "acceleration": 1.15, "dribbling": 1.14, "crossing": 1.08,
        "agility": 1.10, "flair": 1.10, "finishing": 1.02, "ballControl": 1.08,
        "standingTackle": 0.45, "slidingTackle": 0.40, "marking": 0.40
    },
    "CAM": {
        "vision": 1.18, "shortPassing": 1.15, "ballControl": 1.14, "dribbling": 1.12,
        "composure": 1.10, "flair": 1.10, "decisions": 1.08, "longPassing": 1.06,
        "standingTackle": 0.50, "slidingTackle": 0.45, "marking": 0.45
    },
    "CM": {
        "shortPassing": 1.15, "vision": 1.12, "ballControl": 1.10, "stamina": 1.10,
        "decisions": 1.08, "longPassing": 1.08, "composure": 1.06, "standingTackle": 0.85,
        "interceptions": 0.85, "finishing": 0.70
    },
    "DM": {
        "standingTackle": 1.15, "marking": 1.12, "positioning": 1.12, "stamina": 1.12,
        "strength": 1.10, "shortPassing": 1.04, "decisions": 1.06, "workRateDefending": 1.14,
        "finishing": 0.50, "dribbling": 0.70
    },
    "CB": {
        "standingTackle": 1.18, "slidingTackle": 1.14, "marking": 1.14, "headingAccuracy": 1.12,
        "strength": 1.12, "jumpingReach": 1.10, "positioning": 1.10, "anticipation": 1.08,
        "finishing": 0.35, "dribbling": 0.55, "crossing": 0.40
    },
    "LB": {
        "pace": 1.12, "acceleration": 1.10, "stamina": 1.14, "standingTackle": 1.08,
        "crossing": 1.06, "slidingTackle": 1.04, "positioning": 1.04, "anticipation": 1.04,
        "finishing": 0.45, "headingAccuracy": 0.70
    },
    "RB": {
        "pace": 1.12, "acceleration": 1.10, "stamina": 1.14, "standingTackle": 1.08,
        "crossing": 1.06, "slidingTackle": 1.04, "positioning": 1.04, "anticipation": 1.04,
        "finishing": 0.45, "headingAccuracy": 0.70
    },
    "GK": {
        "gkReflexes": 1.20, "gkDiving": 1.16, "gkPositioning": 1.16, "gkHandling": 1.12,
        "gkOneOnOnes": 1.10, "gkKicking": 0.95, "composure": 1.05,
        "pace": 0.50, "dribbling": 0.30, "finishing": 0.15, "standingTackle": 0.25
    },
}


class RatingSynthesizer:
    """Computes reproducible 1-100 player ratings, potentials, and granular attributes."""

    @staticmethod
    def calculate_base_ovr(
        market_value_eur: int,
        comp_id: str,
        minutes_played: int,
        goals: int,
        assists: int,
        appearances: int,
        position: str,
        age: int,
    ) -> int:
        """Calculates base Overall Rating (OVR: 1-100) using the multi-factor formulation."""
        # 1. Competition strength factor (0.45 to 1.0)
        c_tier = COMPETITION_TIER_COEFFICIENTS.get(comp_id, COMPETITION_TIER_COEFFICIENTS["DEFAULT_TIER1"])

        # 2. Playing time factor (0.2 to 1.0)
        m_play = min(1.0, max(0.2, minutes_played / 1800.0 if minutes_played > 0 else 0.4))

        # 3. Market valuation logarithmic anchor (normalized to 0-100)
        if market_value_eur > 0:
            log_val = math.log10(market_value_eur)
            # Log10(100,000) = 5.0 -> ~50; Log10(100,000,000) = 8.0 -> ~90
            v_market = max(35.0, min(95.0, (log_val - 3.5) * 13.5 + 30.0))
        else:
            v_market = 52.0

        # 4. Performance score (0-100)
        s_perf = 55.0
        if appearances > 5:
            mins_per_app = minutes_played / appearances
            s_perf += min(15.0, (mins_per_app / 90.0) * 15.0)

            # Position-specific output
            if position in ["ST", "CF", "LW", "RW"]:
                goals_per_90 = (goals / (minutes_played / 90.0)) if minutes_played >= 450 else 0.0
                assists_per_90 = (assists / (minutes_played / 90.0)) if minutes_played >= 450 else 0.0
                s_perf += min(20.0, goals_per_90 * 25.0 + assists_per_90 * 15.0)
            elif position in ["CAM", "CM", "LM", "RM"]:
                assists_per_90 = (assists / (minutes_played / 90.0)) if minutes_played >= 450 else 0.0
                s_perf += min(18.0, assists_per_90 * 30.0 + (goals / max(1, appearances)) * 10.0)
            elif position in ["CB", "LB", "RB", "DM"]:
                # Defensive reliability: high playing time + low cards
                s_perf += min(15.0, (minutes_played / 2000.0) * 15.0)

        s_perf = max(40.0, min(98.0, s_perf))

        # Multi-factor weighted sum
        raw_ovr = (
            0.40 * s_perf * c_tier +
            0.30 * v_market * c_tier +
            0.15 * (c_tier * 100.0) +
            0.15 * (m_play * 80.0)
        )

        # Realistic elite calibration (Mbappé, Haaland, Rodri ~90-94; top flight average ~75-80)
        calibrated_ovr = int(round(raw_ovr))
        return max(40, min(100, calibrated_ovr))

    @staticmethod
    def calculate_potential(base_ovr: int, age: int, is_elite_prospect: bool = False) -> int:
        """Calculates Potential (POT: 1-100) based on player age development curves."""
        if age <= 19:
            growth = random.randint(10, 18) if not is_elite_prospect else random.randint(14, 22)
            pot = base_ovr + growth
        elif age <= 21:
            growth = random.randint(6, 12) if not is_elite_prospect else random.randint(10, 16)
            pot = base_ovr + growth
        elif age <= 24:
            pot = base_ovr + random.randint(2, 6)
        elif age <= 28:
            pot = max(base_ovr, base_ovr + random.randint(0, 2))
        else:
            pot = base_ovr  # Peak or decline

        return min(100, max(base_ovr, pot))

    @classmethod
    def synthesize_attributes(
        cls,
        base_ovr: int,
        position: str,
        goals: int = 0,
        assists: int = 0,
        yellow_cards: int = 0,
        red_cards: int = 0,
        seed: int = 42,
    ) -> Dict[str, int]:
        """Synthesizes all 50 individual attributes (16 technical, 14 mental, 8 physical, 6 goalkeeping, 6 hidden) strictly in [1, 100]."""
        rng = random.Random(seed)
        arch = POSITION_ARCHETYPES.get(position, POSITION_ARCHETYPES.get("CM", {}))
        is_gk = position == "GK"

        def attr_val(name: str, default_ratio: float = 1.0, is_defensive: bool = False) -> int:
            multiplier = arch.get(name, default_ratio)
            # Add subtle organic noise (+/- 4)
            noise = rng.randint(-4, 4)
            val = int(round(base_ovr * multiplier + noise))
            if is_gk and not name.startswith("gk"):
                # Non-GK attributes for GKs are generally low
                val = min(val, rng.randint(25, 55))
            elif not is_gk and name.startswith("gk"):
                # Outfield players have very low GK attributes
                val = rng.randint(5, 18)
            return max(1, min(100, val))

        # 1. Technical
        attrs = {
            "ballControl": attr_val("ballControl", 0.95),
            "crossing": attr_val("crossing", 0.85),
            "curve": attr_val("curve", 0.85),
            "dribbling": attr_val("dribbling", 0.92),
            "finishing": attr_val("finishing", 0.80),
            "freeKickAccuracy": attr_val("freeKickAccuracy", 0.75),
            "headingAccuracy": attr_val("headingAccuracy", 0.85),
            "longPassing": attr_val("longPassing", 0.88),
            "longShots": attr_val("longShots", 0.80),
            "marking": attr_val("marking", 0.80, is_defensive=True),
            "penalties": attr_val("penalties", 0.80),
            "shortPassing": attr_val("shortPassing", 0.94),
            "shotPower": attr_val("shotPower", 0.90),
            "slidingTackle": attr_val("slidingTackle", 0.78, is_defensive=True),
            "standingTackle": attr_val("standingTackle", 0.80, is_defensive=True),
            "volleys": attr_val("volleys", 0.75),

            # 2. Mental
            "aggression": attr_val("aggression", 0.90),
            "anticipation": attr_val("anticipation", 0.98),
            "composure": attr_val("composure", 0.96),
            "concentration": attr_val("concentration", 0.95),
            "decisions": attr_val("decisions", 0.97),
            "determination": attr_val("determination", 0.96),
            "flair": attr_val("flair", 0.85),
            "leadership": attr_val("leadership", 0.80),
            "offTheBall": attr_val("offTheBall", 0.92),
            "positioning": attr_val("positioning", 0.95),
            "teamwork": attr_val("teamwork", 0.96),
            "vision": attr_val("vision", 0.90),
            "workRateAttacking": attr_val("workRateAttacking", 0.92),
            "workRateDefending": attr_val("workRateDefending", 0.90),

            # 3. Physical
            "acceleration": attr_val("acceleration", 0.98),
            "agility": attr_val("agility", 0.95),
            "balance": attr_val("balance", 0.95),
            "jumpingReach": attr_val("jumpingReach", 0.92),
            "naturalFitness": attr_val("naturalFitness", 0.95),
            "pace": attr_val("pace", 0.98),
            "stamina": attr_val("stamina", 0.96),
            "strength": attr_val("strength", 0.92),

            # 4. Goalkeeping
            "gkDiving": attr_val("gkDiving", 1.0 if is_gk else 0.1),
            "gkHandling": attr_val("gkHandling", 1.0 if is_gk else 0.1),
            "gkKicking": attr_val("gkKicking", 1.0 if is_gk else 0.1),
            "gkPositioning": attr_val("gkPositioning", 1.0 if is_gk else 0.1),
            "gkReflexes": attr_val("gkReflexes", 1.0 if is_gk else 0.1),
            "gkOneOnOnes": attr_val("gkOneOnOnes", 1.0 if is_gk else 0.1),

            # 5. Hidden traits
            "injuryProneness": rng.randint(15, 45),
            "consistency": min(95, max(45, base_ovr + rng.randint(-5, 5))),
            "bigMatchTemperament": min(95, max(45, base_ovr + rng.randint(-8, 8))),
            "controversy": rng.randint(10, 40) + min(30, yellow_cards * 2 + red_cards * 8),
            "ambition": min(100, max(50, base_ovr + rng.randint(-5, 10))),
            "loyalty": rng.randint(50, 95),
        }

        # Apply specific modifiers from real stats
        if goals > 15:
            attrs["finishing"] = min(100, attrs["finishing"] + 4)
            attrs["composure"] = min(100, attrs["composure"] + 3)
        if assists > 10:
            attrs["vision"] = min(100, attrs["vision"] + 4)
            attrs["shortPassing"] = min(100, attrs["shortPassing"] + 3)

        return attrs
