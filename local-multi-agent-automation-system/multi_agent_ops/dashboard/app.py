"""Streamlit dashboard for the local multi-agent ops system."""

from __future__ import annotations

import json
import os
import sqlite3

import pandas as pd
import streamlit as st

from config.settings import settings


st.set_page_config(page_title="Multi-Agent Ops Dashboard", layout="wide")


@st.cache_data(ttl=5)
def load_data() -> dict[str, pd.DataFrame]:
    if not os.path.exists(settings.db_path):
        return {"runs": pd.DataFrame(), "subtasks": pd.DataFrame(), "thoughts": pd.DataFrame()}

    conn = sqlite3.connect(settings.db_path)
    try:
        runs = pd.read_sql_query("SELECT * FROM task_runs ORDER BY created_at DESC", conn)
        subtasks = pd.read_sql_query("SELECT * FROM subtasks ORDER BY created_at DESC", conn)
        thoughts = pd.read_sql_query("SELECT * FROM thought_logs ORDER BY timestamp DESC", conn)
        return {"runs": runs, "subtasks": subtasks, "thoughts": thoughts}
    finally:
        conn.close()


def main() -> None:
    st.title("Multi-Agent Ops Dashboard")
    st.caption("Local monitoring panel for DAG execution, persistence, and thought traces.")

    data = load_data()
    runs = data["runs"]
    subtasks = data["subtasks"]
    thoughts = data["thoughts"]

    col1, col2, col3, col4 = st.columns(4)
    col1.metric("Runs", len(runs))
    col2.metric("Subtasks", len(subtasks))
    col3.metric("Thought logs", len(thoughts))
    col4.metric("Completed", int((subtasks["status"] == "completed").sum()) if not subtasks.empty else 0)

    st.divider()

    tab1, tab2, tab3 = st.tabs(["Runs", "Subtasks", "Thoughts"])

    with tab1:
        st.dataframe(runs, use_container_width=True)

    with tab2:
        st.dataframe(subtasks, use_container_width=True)

    with tab3:
        st.dataframe(thoughts, use_container_width=True)

        if not thoughts.empty:
            selected = st.selectbox("Select task", thoughts["subtask_id"].dropna().unique().tolist())
            filtered = thoughts[thoughts["subtask_id"] == selected]
            for _, row in filtered.iterrows():
                with st.expander(f"{row['agent_name']} - {row['timestamp']}"):
                    st.write("Thought", row["thought"])
                    st.write("Action", row["action"])
                    st.write("Observation", row["observation"])


if __name__ == "__main__":
    main()
