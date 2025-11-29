import sqlite3
import os
from datetime import datetime

# Define the path to the SQLite database file
DATABASE = 'synaapz.db'

# --- 1. SQL Schema Definitions ---

# Lookup Tables (Unchanged)
STATUS_LOOKUPS = """
CREATE TABLE IF NOT EXISTS lkp_status (
    name TEXT PRIMARY KEY NOT NULL,
    sort_order INTEGER
);
"""
STAGE_LOOKUPS = """
CREATE TABLE IF NOT EXISTS lkp_stage (
    name TEXT PRIMARY KEY NOT NULL,
    sort_order INTEGER
);
"""
PRIORITY_LOOKUPS = """
CREATE TABLE IF NOT EXISTS lkp_priority (
    name TEXT PRIMARY KEY NOT NULL,
    sort_order INTEGER
);
"""
ENVIRONMENT_LOOKUPS = """
CREATE TABLE IF NOT EXISTS lkp_environment (
    name TEXT PRIMARY KEY NOT NULL,
    status TEXT
);
"""
CATEGORIES_TABLE = """
CREATE TABLE IF NOT EXISTS categories (
    cat_id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    status TEXT
);
"""
PROJECTS_TABLE = """
CREATE TABLE IF NOT EXISTS projects (
    prj_id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    status TEXT
);
"""
SUBCATEGORIES_TABLE = """
CREATE TABLE IF NOT EXISTS subcategories (
    scat_id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    status TEXT,
    category_id TEXT,
    FOREIGN KEY (category_id) REFERENCES categories (cat_id)
);
"""

# Settings Table - Updated schema to allow for user-added columns
COLUMN_SETTINGS_TABLE = """
CREATE TABLE IF NOT EXISTS column_settings (
    column_name TEXT PRIMARY KEY NOT NULL, -- Internal DB name (e.g., 'title', 'status_name', 'text_col_1')
    display_name TEXT NOT NULL,          -- User-facing name (e.g., 'Task Name')
    column_type TEXT NOT NULL,           -- Data type/lookup: 'text', 'date', 'lookup_status', 'text_col_X'
    is_visible INTEGER NOT NULL,         -- 1 for visible, 0 for hidden
    is_default INTEGER NOT NULL,         -- 1 for system default, 0 for user-added (cannot be removed)
    sort_order INTEGER
);
"""

# Main Transactional Table (Tasks) - Simplified mandatory fields + generic text columns
TASKS_TABLE = """
CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,                -- Mandatory: 'Task Name'
    status_name TEXT NOT NULL,          -- Mandatory: 'Status'

    -- Lookups linked directly to specific DB fields (cannot be changed/removed easily)
    project_id TEXT,
    category_id TEXT,
    subcategory_id TEXT,
    environment_name TEXT,
    priority_name TEXT,
    stage_name TEXT,
    
    -- Audit Fields (Mandatory)
    created_at TEXT NOT NULL,
    due_date TEXT,
    is_archived INTEGER NOT NULL DEFAULT 0,

    -- Generic columns for user flexibility (Up to 10 generic text fields)
    text_col_1 TEXT,
    text_col_2 TEXT,
    text_col_3 TEXT,
    text_col_4 TEXT,
    text_col_5 TEXT,
    text_col_6 TEXT,
    text_col_7 TEXT,
    text_col_8 TEXT,
    text_col_9 TEXT,
    text_col_10 TEXT,

    -- Define Foreign Key Constraints (Ensure constraints align with lookups)
    FOREIGN KEY (project_id) REFERENCES projects (prj_id),
    FOREIGN KEY (category_id) REFERENCES categories (cat_id),
    FOREIGN KEY (subcategory_id) REFERENCES subcategories (scat_id),
    FOREIGN KEY (environment_name) REFERENCES lkp_environment (name),
    FOREIGN KEY (priority_name) REFERENCES lkp_priority (name),
    FOREIGN KEY (status_name) REFERENCES lkp_status (name),
    FOREIGN KEY (stage_name) REFERENCES lkp_stage (name)
);
"""

# --- 2. Initial Data for Lookup Tables (Unchanged) ---

INITIAL_STATUS = [
    ('TBD', 1), ('In Progress', 2), ('Done', 3), ('Waiting', 4), ('Cancelled', 5)
]
INITIAL_STAGE = [
    ('Backlog', 1), ('Analysis', 2), ('Execute', 3), ('Review', 4), ('Done', 5)
]
INITIAL_PRIORITY = [
    ('Low', 1), ('Medium', 2), ('High', 3), ('Critical', 4)
]
INITIAL_ENVIRONMENT = [
    ('PRD', 'Active'), ('ACC', 'Active'), ('TEST', 'Active'), ('OTHERS', 'Active')
]
INITIAL_CATEGORIES = [
    ('cat1', 'IT Operations', 'Active'), ('cat2', 'Agile Dev', 'Active'), 
    ('cat3', 'Documentation', 'Active'), ('cat4', 'Communication', 'Active'),
    ('cat5', 'CloudOps', 'Active')
]
INITIAL_PROJECTS = [
    ('prj-1', 'DAR Implementation', 'Active'), ('prj-2', 'ADIA', 'Active'), 
    ('prj-3', 'Pentest', 'Active'), ('prj-4', 'Migration 2025', 'Active'), 
    ('prj-5', 'Q3 Initiatives', 'Active')
]
INITIAL_SUBCATEGORIES = [
    ('Scat1', 'Incidents', 'Active', 'cat1'), 
    ('Scat2', 'Changes', 'Active', 'cat1'), 
    ('Scat3', 'Maint. Weekend', 'Active', 'cat1'), 
    ('Scat4', 'EDM Server Config', 'InActive', 'cat2'),
    ('Scat5', 'Azure Setup', 'Active', 'cat5')
]


# Initial data for column visibility settings (Updated to use new schema and generic columns)
# (column_name, display_name, column_type, is_visible, is_default, sort_order)
INITIAL_COLUMN_SETTINGS = [
    ('title', 'Task Name', 'text', 1, 1, 1), 
    ('status_name', 'Status', 'lookup_status', 1, 1, 2), 
    ('project_id', 'Project', 'lookup_projects', 1, 1, 3), 
    ('category_id', 'Category', 'lookup_categories', 1, 1, 4),
    ('priority_name', 'Priority', 'lookup_priority', 1, 1, 5), 
    ('due_date', 'Due Date', 'date', 1, 1, 6),
    ('stage_name', 'Stage', 'lookup_stage', 0, 1, 7), 
    ('subcategory_id', 'Sub-Category', 'lookup_subcategories', 0, 1, 8),
    ('environment_name', 'Environment', 'lookup_environment', 0, 1, 9),

    # User-defined/Generic Columns (Mapped from previous request, now stored in generic columns)
    ('text_col_1', 'Service/Component', 'text', 0, 0, 10), # Formerly service_component
    ('text_col_2', 'Assigned To', 'text', 0, 0, 11),       # Formerly assigned_to
    ('text_col_3', 'Stakeholders', 'text', 0, 0, 12),
    ('text_col_4', 'Dependencies', 'text', 0, 0, 13),
    ('text_col_5', 'Blocked By', 'text', 0, 0, 14),
    ('text_col_6', 'CI/CD Pipeline', 'text', 0, 0, 15),
    ('text_col_7', 'Link', 'text', 0, 0, 16),
    ('text_col_8', 'Tags', 'text', 0, 0, 17),
    ('text_col_9', 'Notes', 'text', 0, 0, 18),
    ('text_col_10', 'Description', 'text', 0, 0, 19), 
]

# --- 3. Main Initialization Function ---

def init_db():
    """Initializes the database: creates tables and inserts lookup data."""
    conn = None
    try:
        # Delete old DB file to ensure the new schema is applied
        if os.path.exists(DATABASE):
            os.remove(DATABASE)
            print(f"Removed old database file: {DATABASE}")

        conn = sqlite3.connect(DATABASE)
        cursor = conn.cursor()

        # Helper to insert initial data
        def insert_data_if_empty(table_name, data, columns):
            print(f"Inserting initial data into {table_name}...")
            placeholders = ', '.join(['?'] * len(columns))
            sql = f"INSERT INTO {table_name} ({', '.join(columns)}) VALUES ({placeholders})"
            cursor.executemany(sql, data)

        # 1. Create Lookup and Settings Tables
        cursor.execute(STATUS_LOOKUPS)
        cursor.execute(STAGE_LOOKUPS)
        cursor.execute(PRIORITY_LOOKUPS)
        cursor.execute(ENVIRONMENT_LOOKUPS)
        cursor.execute(CATEGORIES_TABLE)
        cursor.execute(PROJECTS_TABLE)
        cursor.execute(SUBCATEGORIES_TABLE)
        cursor.execute(COLUMN_SETTINGS_TABLE) # NEW SCHEMA APPLIED HERE

        # 2. Create Main Tasks Table
        cursor.execute(TASKS_TABLE)

        # 3. Insert Initial Lookup Data
        insert_data_if_empty('lkp_status', INITIAL_STATUS, ['name', 'sort_order'])
        insert_data_if_empty('lkp_stage', INITIAL_STAGE, ['name', 'sort_order'])
        insert_data_if_empty('lkp_priority', INITIAL_PRIORITY, ['name', 'sort_order'])
        insert_data_if_empty('lkp_environment', INITIAL_ENVIRONMENT, ['name', 'status'])
        
        insert_data_if_empty('categories', INITIAL_CATEGORIES, ['cat_id', 'name', 'status'])
        insert_data_if_empty('projects', INITIAL_PROJECTS, ['prj_id', 'name', 'status'])
        insert_data_if_empty('subcategories', INITIAL_SUBCATEGORIES, ['scat_id', 'name', 'status', 'category_id'])

        # 4. Insert Initial Column Settings
        insert_data_if_empty(
            'column_settings', 
            INITIAL_COLUMN_SETTINGS, 
            ['column_name', 'display_name', 'column_type', 'is_visible', 'is_default', 'sort_order']
        )
        
        # 5. Add a simple initial task (optional, for testing)
        initial_task_sql = """
        INSERT INTO tasks (title, status_name, created_at, project_id, category_id, priority_name)
        VALUES (?, ?, ?, ?, ?, ?)
        """
        cursor.execute(initial_task_sql, (
            "Review Q3 Project Goals", 
            "In Progress", 
            datetime.now().isoformat(),
            'prj-5',
            'cat2',
            'High'
        ))


        conn.commit()
        print(f"Database {DATABASE} initialized successfully with all tables and lookup data.")
        
    except sqlite3.Error as e:
        print(f"An error occurred during database initialization: {e}")
    finally:
        if conn:
            conn.close()

if __name__ == '__main__':
    init_db()