DD_SCHEMA = [
    {
        "section": "company_profile",
        "label": "Company Profile",
        "fields": [
            {"key": "company.legal_name", "label": "Legal Name", "type": "text"},
            {"key": "company.dba", "label": "DBA", "type": "text"},
            {"key": "company.incorporation_jurisdiction", "label": "Incorporation Jurisdiction", "type": "text"},
            {"key": "company.founding_date", "label": "Founding Date", "type": "text"},
            {"key": "company.sector", "label": "Sector / Sub-Sector", "type": "text"},
            {
                "key": "company.stage",
                "label": "Stage",
                "type": "select",
                "options": ["pre-seed", "seed", "series-a", "series-b", "growth"],
            },
            {"key": "company.description", "label": "One-Line Description", "type": "textarea"},
        ],
    },
    {
        "section": "founders_team",
        "label": "Founders & Team",
        "fields": [
            {"key": "founders.1.name", "label": "Founder 1 — Name", "type": "text"},
            {"key": "founders.1.role", "label": "Founder 1 — Role", "type": "text"},
            {"key": "founders.1.linkedin", "label": "Founder 1 — LinkedIn", "type": "text"},
            {"key": "founders.1.prior_companies", "label": "Founder 1 — Prior Companies", "type": "text"},
            {
                "key": "founders.1.reference_call_status",
                "label": "Founder 1 — Reference Call Status",
                "type": "select",
                "options": ["not-started", "in-progress", "complete"],
            },
            {"key": "founders.2.name", "label": "Founder 2 — Name", "type": "text"},
            {"key": "founders.2.role", "label": "Founder 2 — Role", "type": "text"},
            {"key": "founders.2.linkedin", "label": "Founder 2 — LinkedIn", "type": "text"},
            {"key": "founders.2.prior_companies", "label": "Founder 2 — Prior Companies", "type": "text"},
            {
                "key": "founders.2.reference_call_status",
                "label": "Founder 2 — Reference Call Status",
                "type": "select",
                "options": ["not-started", "in-progress", "complete"],
            },
            {
                "key": "founders.background_check_status",
                "label": "Background Check Status",
                "type": "select",
                "options": ["not-started", "in-progress", "complete"],
            },
        ],
    },
    {
        "section": "cap_table",
        "label": "Cap Table & Deal Terms",
        "fields": [
            {"key": "cap_table.fully_diluted_shares", "label": "Fully Diluted Shares", "type": "text"},
            {"key": "cap_table.option_pool_pct", "label": "Option Pool %", "type": "text"},
            {"key": "cap_table.option_pool_refresh_history", "label": "Option Pool Refresh History", "type": "textarea"},
            {"key": "cap_table.round_valuation", "label": "Round Valuation", "type": "text"},
            {
                "key": "cap_table.instrument_type",
                "label": "Instrument Type",
                "type": "select",
                "options": ["SAFE", "priced-round", "convertible-note", "other"],
            },
            {"key": "cap_table.pro_rata_rights", "label": "Pro-Rata Rights", "type": "text"},
            {"key": "cap_table.ownership_breakdown", "label": "Ownership Breakdown (by class)", "type": "textarea"},
            {"key": "cap_table.flags", "label": "Flags / Anomalies", "type": "textarea"},
        ],
    },
    {
        "section": "financials",
        "label": "Financials",
        "fields": [
            {"key": "financials.current_revenue", "label": "Current Revenue (ARR / MRR)", "type": "text"},
            {"key": "financials.revenue_growth_rate", "label": "Revenue Growth Rate (YoY)", "type": "text"},
            {"key": "financials.burn_rate", "label": "Monthly Burn", "type": "text"},
            {"key": "financials.runway_months", "label": "Runway (months)", "type": "text"},
            {"key": "financials.customer_concentration", "label": "Customer Concentration (top N as % revenue)", "type": "textarea"},
            {"key": "financials.nrr", "label": "NRR", "type": "text"},
            {"key": "financials.cac", "label": "CAC", "type": "text"},
            {"key": "financials.ltv", "label": "LTV", "type": "text"},
        ],
    },
    {
        "section": "legal_compliance",
        "label": "Legal & Compliance",
        "fields": [
            {
                "key": "legal.ip_assignment_status",
                "label": "IP Assignment Status",
                "type": "select",
                "options": ["complete", "pending", "not-done"],
            },
            {"key": "legal.material_contracts", "label": "Material Contracts / MSAs", "type": "textarea"},
            {"key": "legal.litigation_history", "label": "Litigation History", "type": "textarea"},
            {"key": "legal.regulatory_exposure", "label": "Regulatory Exposure", "type": "textarea"},
        ],
    },
    {
        "section": "market_competition",
        "label": "Market & Competition",
        "fields": [
            {"key": "market.tam", "label": "TAM (with source)", "type": "text"},
            {"key": "market.sam", "label": "SAM (with source)", "type": "text"},
            {"key": "market.som", "label": "SOM (with source)", "type": "text"},
            {"key": "market.competitive_landscape", "label": "Competitive Landscape", "type": "textarea"},
        ],
    },
    {
        "section": "reference_calls",
        "label": "Reference Calls",
        "fields": [
            {"key": "references.calls_list", "label": "Calls (participants, relationship to founder)", "type": "textarea"},
            {"key": "references.synthesized_themes", "label": "Synthesized Themes", "type": "textarea"},
            {"key": "references.transcript_ref", "label": "Transcript Reference / Link", "type": "text"},
        ],
    },
    {
        "section": "internal_notes",
        "label": "Internal Notes & Decision Log",
        "fields": [
            {"key": "internal.partner_commentary", "label": "Partner Commentary", "type": "textarea"},
            {
                "key": "internal.decision",
                "label": "Decision",
                "type": "select",
                "options": ["in-review", "pass", "proceed", "closed"],
            },
            {"key": "internal.decision_rationale", "label": "Decision Rationale", "type": "textarea"},
        ],
    },
]

ALL_FIELD_KEYS = [field["key"] for section in DD_SCHEMA for field in section["fields"]]
