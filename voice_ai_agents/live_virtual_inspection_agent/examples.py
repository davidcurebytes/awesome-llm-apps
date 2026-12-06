"""Demo prompts and fixture ids for Live Virtual Inspection."""

BASEMENT_WATER = """
I'm Maya Singh, policy H0-44721. You can reach me at 415-555-0134.
Our finished basement at 1842 Larimer Street in Denver flooded on March 18, 2026
after the sump pump failed. Nobody is hurt and there is no electrical hazard.
Carpet is soaked and the water line is about four inches up the drywall.
Estimated damage is around $18,000.
"""

WIND_ROOF = """
Elena Park, policy H0-88310, elena.park@example.com. A storm hit our roof at
902 Cedar Lane, Austin on May 2, 2026. Several shingles lifted on the south slope
and the gutter is dented. No one is hurt. I have not climbed on the roof.
"""

AUTO_FRONT_IMPACT = """
Jordan Lee, policy AUTO-90210, text 503-555-0199. On April 2, 2026 near SE 12th
and Hawthorne in Portland another car hit my front driver side. Nobody needed an
ambulance. Police report PDX-24-8811. The bumper and headlight are smashed but
the car is still driveable.
"""

DEMO_PROMPTS = {
    "basement_water": BASEMENT_WATER,
    "wind_roof": WIND_ROOF,
    "auto_front_impact": AUTO_FRONT_IMPACT,
}

FIXTURE_IDS = ("basement_water", "wind_roof", "front_impact")
