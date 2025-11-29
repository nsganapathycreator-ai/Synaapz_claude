from flask import Flask, render_template, jsonify, request
import sqlite3
from database import DATABASE, init_db
import datetime

# --- 1. App Initialization ---

app = Flask(__name__, static_folder='static', template_folder='templates')

# Function to easily get a database connection
def get_db_connection():
    conn = sqlite3.connect(DATABASE)
    # Set row_factory to sqlite3.Row for dictionary-like access to columns
    conn.row_factory = sqlite3.Row
    return conn

# Helper function to execute and commit SQL (Used for C, U, D)
def execute_crud_sql(sql, params):
    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(sql, params)
        conn.commit()
        conn.close()
        return True
    except sqlite3.Error as e:
        print(f"Database CRUD Error: {e}")
        conn.close()
        return False

# --- 2. Database Initialization on Startup ---

with app.app_context():
    init_db()


# --- 3. API Routes ---

# A. Frontend Route: Serves the main HTML file
@app.route('/')
def index():
    """Serves the main application shell (index.html)."""
    return render_template('index.html')


# B. API Route: Fetches all required lookup data for dropdowns
@app.route('/api/lookups', methods=['GET'])
def get_all_lookups():
    """Returns a JSON object containing all static lookup tables."""
    data = {}
    conn = get_db_connection()
    cursor = conn.cursor()

    tables = [
        'lkp_status', 'lkp_stage', 'lkp_priority', 'lkp_environment', 
        'categories', 'projects'
    ]

    for table in tables:
        try:
            cursor.execute(f"SELECT * FROM {table}")
            rows = [dict(row) for row in cursor.fetchall()]
            data[table] = rows
        except sqlite3.Error as e:
            print(f"Error fetching data from table {table}: {e}")
            data[table] = []

    conn.close()
    return jsonify(data)


# C. API Route: Fetches subcategories filtered by category (required for dynamic dropdowns)
@app.route('/api/subcategories/<category_id>', methods=['GET'])
def get_subcategories_by_category(category_id):
    """Returns subcategories linked to the given category ID."""
    conn = get_db_connection()
    cursor = conn.cursor()
    
    cursor.execute(
        "SELECT scat_id, name, status FROM subcategories WHERE category_id = ?", 
        (category_id,)
    )
    rows = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return jsonify(subcategories=rows)


# D. API Route: Get Task Table Column Settings (ADMIN)
@app.route('/api/admin/columns', methods=['GET'])
def get_column_settings():
    """Returns the current visibility, type, and default settings for Task table columns."""
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Fetch all relevant column setting fields
    sql = "SELECT column_name, display_name, column_type, is_visible, is_default, sort_order FROM column_settings ORDER BY sort_order"
    cursor.execute(sql)
    
    columns = [dict(row) for row in cursor.fetchall()]
    conn.close()
    return jsonify(columns)


# E. API Route: Save Task Table Column Settings (ADMIN)
@app.route('/api/admin/columns', methods=['POST'])
def save_column_settings():
    """Updates the display_name, visibility, and sort_order for columns."""
    if not request.json:
        return jsonify({"error": "Invalid request: JSON data required"}), 400
    
    updated_columns = request.json
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        for item in updated_columns:
            # We update display_name, visibility, and sort_order. is_default and column_type are static.
            sql = """
            UPDATE column_settings 
            SET is_visible = ?, sort_order = ?, display_name = ? 
            WHERE column_name = ?
            """
            cursor.execute(sql, (
                item['is_visible'], 
                item['sort_order'], 
                item['display_name'], 
                item['column_name']
            ))
        
        conn.commit()
        conn.close()
        return jsonify({"message": "Column settings updated successfully"}), 200

    except sqlite3.Error as e:
        conn.rollback()
        conn.close()
        return jsonify({"error": f"Database error during update: {e}"}), 500

# F. API Route: Add a new generic column (ADMIN)
@app.route('/api/admin/columns/add', methods=['POST'])
def add_new_column():
    """Adds a new user-defined column using the next available generic text_col_X slot."""
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        # 1. Find the next available generic text_col_X
        # Note: We check columns that are marked as NOT default (is_default = 0)
        cursor.execute("SELECT column_name, is_visible FROM column_settings WHERE column_name LIKE 'text_col_%' AND is_default = 0 ORDER BY sort_order")
        
        existing_generic_cols = [dict(row) for row in cursor.fetchall()]
        
        available_col = None
        for i in range(1, 11): # Check text_col_1 through text_col_10
            col_name_i = f'text_col_{i}'
            
            # Check if this column name exists in settings
            existing_col = next((c for c in existing_generic_cols if c['column_name'] == col_name_i), None)

            if existing_col:
                # If it exists but is currently not visible (was "deleted"), reuse it
                if existing_col['is_visible'] == 0:
                    available_col = col_name_i
                    break
            else:
                # If it doesn't exist at all, this is the first available slot
                available_col = col_name_i
                break
        
        if not available_col:
            return jsonify({"error": "All 10 generic columns are currently in use."}), 400

        # 2. Get the next sort order
        cursor.execute("SELECT MAX(sort_order) FROM column_settings")
        max_sort_order = cursor.fetchone()[0] or 0
        new_sort_order = max_sort_order + 1

        # 3. Insert or Update the column setting
        new_display_name = request.json.get('display_name', f'Custom Field {available_col.split("_")[-1]}')
        
        if existing_col:
            # Update (reactivate) existing generic column
            sql = """
            UPDATE column_settings 
            SET display_name = ?, is_visible = 1, sort_order = ?
            WHERE column_name = ?
            """
            cursor.execute(sql, (new_display_name, new_sort_order, available_col))
        else:
            # Insert new generic column
            sql = """
            INSERT INTO column_settings 
            (column_name, display_name, column_type, is_visible, is_default, sort_order) 
            VALUES (?, ?, ?, 1, 0, ?)
            """
            cursor.execute(sql, (available_col, new_display_name, 'text', new_sort_order))

        conn.commit()
        conn.close()
        return jsonify({
            "message": "Column added successfully", 
            "column_name": available_col, 
            "display_name": new_display_name
        }), 201

    except sqlite3.Error as e:
        conn.rollback()
        conn.close()
        return jsonify({"error": f"Database error: {e}"}), 500


# G. API Route: Delete/Hide a column (ADMIN)
@app.route('/api/admin/columns/delete/<column_name>', methods=['DELETE'])
def delete_column(column_name):
    """Deletes a user-defined column by setting its visibility to 0 and resetting its name."""
    conn = get_db_connection()
    cursor = conn.cursor()

    try:
        # Check if it's a default column (is_default = 1). If so, we cannot delete it.
        cursor.execute("SELECT is_default FROM column_settings WHERE column_name = ?", (column_name,))
        result = cursor.fetchone()
        
        if not result:
            return jsonify({"error": "Column not found."}), 404
        
        is_default = result['is_default']

        if is_default == 1:
            # For default columns, we only set is_visible to 0
            sql = "UPDATE column_settings SET is_visible = 0 WHERE column_name = ?"
            cursor.execute(sql, (column_name,))
            message = "Default column hidden successfully."
        else:
            # For user-added columns, we set is_visible to 0 and reset the display name.
            # We don't physically delete the row to save the text_col_X slot.
            new_display_name = f'Custom Field {column_name.split("_")[-1]}'
            sql = "UPDATE column_settings SET is_visible = 0, display_name = ? WHERE column_name = ?"
            cursor.execute(sql, (new_display_name, column_name))
            message = "User-defined column deleted (hidden) successfully."
            
        conn.commit()
        conn.close()
        return jsonify({"message": message}), 200

    except sqlite3.Error as e:
        conn.rollback()
        conn.close()
        return jsonify({"error": f"Database error during deletion: {e}"}), 500


# F. Generic Lookup Table APIs (CRUD) - ADMIN (Unchanged)
ALLOWED_LOOKUP_TABLES = ['categories', 'projects', 'lkp_status', 'lkp_priority', 'lkp_environment', 'subcategories', 'lkp_stage']

# 1. READ (Get all items in a lookup table)
@app.route('/api/data_model/<table_name>', methods=['GET'])
def get_lookup_data(table_name):
    if table_name not in ALLOWED_LOOKUP_TABLES:
        return jsonify({"error": "Invalid lookup table name"}), 400

    conn = get_db_connection()
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    
    try:
        # For subcategories, we join to get the parent category name for display
        if table_name == 'subcategories':
            sql = """
            SELECT 
                s.scat_id, s.name, s.status, s.category_id, c.name AS category_name
            FROM subcategories s
            JOIN categories c ON s.category_id = c.cat_id
            ORDER BY s.name
            """
        elif table_name in ['lkp_status', 'lkp_priority', 'lkp_stage']:
            sql = f"SELECT * FROM {table_name} ORDER BY sort_order"
        else:
            sql = f"SELECT * FROM {table_name} ORDER BY name"
            
        cursor.execute(sql)
        rows = [dict(row) for row in cursor.fetchall()]
        conn.close()
        return jsonify(rows)
    except sqlite3.Error as e:
        conn.close()
        return jsonify({"error": f"Database error: {e}"}), 500


# 2. CREATE (Add a new item to a lookup table)
@app.route('/api/data_model/<table_name>', methods=['POST'])
def create_lookup_item(table_name):
    if table_name not in ALLOWED_LOOKUP_TABLES or 'name' not in request.json:
        return jsonify({"error": "Invalid request or missing name field"}), 400
    
    name = request.json.get('name')
    status = request.json.get('status', 'Active')
    sort_order = request.json.get('sort_order', 99)
    category_id = request.json.get('category_id') # For subcategories

    if table_name == 'categories':
        item_id = name.lower().replace(' ', '-').replace('/', '').replace('.', '')[:10]
        sql = "INSERT INTO categories (cat_id, name, status) VALUES (?, ?, ?)"
        if execute_crud_sql(sql, (item_id, name, status)):
            return jsonify({"message": f"{table_name} created", "cat_id": item_id}), 201
    
    elif table_name == 'projects':
        item_id = name.lower().replace(' ', '-').replace('/', '').replace('.', '')[:10]
        sql = "INSERT INTO projects (prj_id, name, status) VALUES (?, ?, ?)"
        if execute_crud_sql(sql, (item_id, name, status)):
            return jsonify({"message": f"{table_name} created", "prj_id": item_id}), 201
    
    elif table_name == 'subcategories' and category_id:
        item_id = name.lower().replace(' ', '-').replace('/', '').replace('.', '')[:10]
        sql = "INSERT INTO subcategories (scat_id, name, status, category_id) VALUES (?, ?, ?, ?)"
        if execute_crud_sql(sql, (item_id, name, status, category_id)):
            return jsonify({"message": f"{table_name} created", "scat_id": item_id}), 201

    elif table_name in ['lkp_environment']:
         sql = f"INSERT INTO {table_name} (name, status) VALUES (?, ?)"
         if execute_crud_sql(sql, (name, status)):
            return jsonify({"message": f"{table_name} created"}), 201
            
    elif table_name in ['lkp_status', 'lkp_priority', 'lkp_stage']:
         sql = f"INSERT INTO {table_name} (name, sort_order) VALUES (?, ?)"
         if execute_crud_sql(sql, (name, sort_order)):
            return jsonify({"message": f"{table_name} created"}), 201

    return jsonify({"error": "Failed to create item or missing required fields"}), 500


# 3. UPDATE (Edit an existing item)
@app.route('/api/data_model/<table_name>/<item_id>', methods=['PUT'])
def update_lookup_item(table_name, item_id):
    if table_name not in ALLOWED_LOOKUP_TABLES or not request.json:
        return jsonify({"error": "Invalid request or unsupported table"}), 400
    
    name = request.json.get('name')
    status = request.json.get('status')
    sort_order = request.json.get('sort_order')
    category_id = request.json.get('category_id') # For subcategories

    if table_name == 'categories':
        sql = "UPDATE categories SET name = ?, status = ? WHERE cat_id = ?"
        params = (name, status, item_id)
    elif table_name == 'projects':
        sql = "UPDATE projects SET name = ?, status = ? WHERE prj_id = ?"
        params = (name, status, item_id)
    elif table_name == 'subcategories':
        sql = "UPDATE subcategories SET name = ?, status = ?, category_id = ? WHERE scat_id = ?"
        params = (name, status, category_id, item_id)
    elif table_name in ['lkp_environment']:
         sql = f"UPDATE {table_name} SET name = ?, status = ? WHERE name = ?"
         params = (name, status, item_id)
    elif table_name in ['lkp_status', 'lkp_priority', 'lkp_stage']:
         sql = f"UPDATE {table_name} SET name = ?, sort_order = ? WHERE name = ?"
         params = (name, sort_order, item_id)
    else:
        return jsonify({"error": "Failed to update item"}), 500

    if execute_crud_sql(sql, params):
        return jsonify({"message": f"{table_name} updated"}), 200

    return jsonify({"error": "Failed to update item"}), 500


# 4. DELETE (Remove an item)
@app.route('/api/data_model/<table_name>/<item_id>', methods=['DELETE'])
def delete_lookup_item(table_name, item_id):
    if table_name not in ALLOWED_LOOKUP_TABLES:
        return jsonify({"error": "Unsupported table for deletion"}), 400
    
    if table_name == 'categories':
        sql = "DELETE FROM categories WHERE cat_id = ?"
    elif table_name == 'projects':
        sql = "DELETE FROM projects WHERE prj_id = ?"
    elif table_name == 'subcategories':
        sql = "DELETE FROM subcategories WHERE scat_id = ?"
    elif table_name in ['lkp_status', 'lkp_priority', 'lkp_environment', 'lkp_stage']:
        # Simple lookups use 'name' as PK
        sql = f"DELETE FROM {table_name} WHERE name = ?"
    else:
        return jsonify({"error": "Failed to delete item"}), 500

    if execute_crud_sql(sql, (item_id,)):
        return jsonify({"message": f"{table_name} deleted"}), 200

    return jsonify({"error": "Failed to delete item"}), 500


# --- 4. Running the App ---

if __name__ == '__main__':
    app.run(debug=True)