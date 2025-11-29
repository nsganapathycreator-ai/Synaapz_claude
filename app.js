// app.js

// Define the content and title for each page route (Unchanged)
const pageRoutes = {
    'nav-home': {
        title: 'Home Dashboard',
        content: `
            <div class="page-placeholder">
                <p>Welcome to Synaapz! This will be your personalized dashboard with critical metrics, recent activity, and tasks due today.</p>
                <i class="fa-solid fa-house fa-4x"></i>
            </div>
        `
    },
    'nav-search': {
        title: 'Global Search',
        content: `
            <div class="page-placeholder">
                <p>Search across all tasks, projects, notes, and knowledge base entries.</p>
                <input type="text" placeholder="Start typing to search..." class="search-input">
                <i class="fa-solid fa-magnifying-glass fa-4x"></i>
            </div>
        `
    },
    'nav-data': {
        title: 'Data Management View (CRUD)',
        content: `
            <div class="page-placeholder">
                <p>This page will host the robust Create, Read, Update, Delete (CRUD) interface for all core data types in Synaapz.</p>
                <i class="fa-solid fa-database fa-4x"></i>
            </div>
        `
    },
    'nav-tasks': {
        title: 'Tasks Table View',
        content: `
            <div class="page-placeholder">
                <p>A comprehensive, filterable, and sortable table view for all team tasks.</p>
                <i class="fa-solid fa-square-check fa-4x"></i>
            </div>
        `
    },
    'nav-projects': {
        title: 'Projects Kanban Board',
        content: `
            <div class="page-placeholder">
                <p>Manage projects using an interactive drag-and-drop Kanban board.</p>
                <i class="fa-solid fa-diagram-project fa-4x"></i>
            </div>
        `
    },
    'nav-notes': {
        title: 'Knowledge/Notes Wiki',
        content: `
            <div class="page-placeholder">
                <p>A structured repository for team knowledge, SOPs, and technical documentation.</p>
                <i class="fa-solid fa-note-sticky fa-4x"></i>
            </div>
        `
    },
    'nav-settings': {
        title: 'Admin Settings',
        content: `
            <div class="admin-tabs">
                <button class="admin-tab-button active" data-tab="general">General</button>
                <button class="admin-tab-button" data-tab="task-table">Customize Task Table</button>
                <button class="admin-tab-button" data-tab="data-model">Customize Data Model</button>
            </div>
            <div id="admin-content-area">
                <!-- Content will be dynamically loaded here -->
            </div>
        `
    }
};

const mainContent = document.getElementById('main-content');
const navItems = document.querySelectorAll('.nav-item');
let columnSettings = []; // Global variable to hold column state
let categoryLookups = []; // Global variable to hold categories for subcategory dropdowns
let currentLookupTable = 'categories'; // Default lookup table to display

/**
 * Renders the content for the selected page.
 */
function renderPage(pageId) {
    const route = pageRoutes[pageId];
    if (!route) return;

    // 1. Update the main content area
    mainContent.innerHTML = `
        <h2>${route.title}</h2>
        ${route.content}
    `;

    // 2. Manage the active navigation state
    navItems.forEach(item => {
        item.classList.remove('active');
    });
    document.getElementById(pageId).classList.add('active');

    // 3. SPECIAL CASE: Admin Page Initialization
    if (pageId === 'nav-settings') {
        setTimeout(setupAdminPage, 0); 
    }
}

/**
 * Initialize the event listeners for all navigation links.
 */
function initializeNavigation() {
    navItems.forEach(item => {
        item.addEventListener('click', (event) => {
            event.preventDefault(); 
            const pageId = item.id;
            renderPage(pageId);
        });
    });

    // Load the initial page content (Home) on load
    renderPage('nav-home');
}

document.addEventListener('DOMContentLoaded', initializeNavigation);


// ========================================================================
//                           ADMIN SETTINGS LOGIC 
// ========================================================================

function setupAdminPage() {
    const tabButtons = document.querySelectorAll('.admin-tab-button');
    tabButtons.forEach(button => {
        button.addEventListener('click', (event) => {
            document.querySelectorAll('.admin-tabs .admin-tab-button').forEach(btn => btn.classList.remove('active'));
            event.target.classList.add('active');
            renderAdminTab(event.target.dataset.tab);
        });
    });

    renderAdminTab('general');
}

function renderAdminTab(tabName) {
    const contentArea = document.getElementById('admin-content-area');
    contentArea.innerHTML = ''; 

    if (tabName === 'task-table') {
        fetchColumnSettings();
    } else if (tabName === 'data-model') {
        fetch('/api/lookups')
            .then(res => res.json())
            .then(data => {
                categoryLookups = data.categories || [];
                setupDataModelCustomization(contentArea);
            })
            .catch(error => {
                contentArea.innerHTML = `<p style="color:red;">Error loading lookup data: ${error.message}</p>`;
                console.error('Error fetching lookups for Data Model:', error);
            });
    } else { // 'general'
        contentArea.innerHTML = `
            <h3>General Settings</h3>
            <div class="page-placeholder">
                <p>General application settings will be placed here.</p>
            </div>
        `;
    }
}


// --- 1. Customize Task Table (Column Visibility, Ordering, CRUD) ---

/**
 * Fetches column settings from the backend API.
 */
function fetchColumnSettings() {
    const contentArea = document.getElementById('admin-content-area');
    contentArea.innerHTML = '<h3>Customize Task Table</h3><p>Loading settings...</p>';

    fetch('/api/admin/columns')
        .then(response => response.json())
        .then(data => {
            columnSettings = data; 
            renderColumnCustomizationUI(data);
        })
        .catch(error => {
            contentArea.innerHTML = `<p style="color:red;">Error loading column settings: ${error.message}</p>`;
            console.error('Error fetching column settings:', error);
        });
}

/**
 * Renders the UI for column customization, including drag-and-drop.
 */
function renderColumnCustomizationUI(columns) {
    const contentArea = document.getElementById('admin-content-area');
    
    let html = `<h3>Customize Task Table</h3>`;
    html += `<p>Drag and drop items to reorder columns. Toggle visibility and edit the display name.</p>`;
    
    // Add New Column Section
    html += `
        <div style="background-color: #f7f9fb; padding: 15px; border-radius: 4px; margin-bottom: 20px; border: 1px solid #e0e0e0;">
            <div style="display: flex; align-items: center;">
                <input type="text" id="new-column-name" placeholder="New Column Display Name" style="padding: 8px; margin-right: 10px; border: 1px solid #ccc; border-radius: 4px; flex-grow: 1;">
                <button class="save-button" style="margin-top: 0; padding: 8px 15px; font-size: 1em; background-color: #28a745;" 
                        onclick="addNewColumn()">Add New Column</button>
            </div>
            <small style="color: #6c757d;">You can add up to 10 custom text fields.</small>
        </div>
    `;


    html += `<div id="column-list" class="sortable-list">`;

    // Sort columns by sort_order for initial rendering
    columns.sort((a, b) => a.sort_order - b.sort_order);

    columns.forEach(col => {
        const isDefault = col.is_default === 1;
        const checked = col.is_visible ? 'checked' : '';
        const lockedClass = isDefault ? 'settings-list-item-default' : '';

        html += `
            <div class="settings-list-item ${lockedClass}" data-column="${col.column_name}" draggable="true">
                <i class="fa-solid fa-grip-lines handle" style="cursor: grab; margin-right: 10px; color: ${isDefault ? 'var(--secondary-color)' : 'var(--primary-color)'};"></i>
                
                <!-- Display Name Input -->
                <input type="text" value="${col.display_name}" data-field="display_name" data-column="${col.column_name}" 
                       style="flex-grow: 1; margin-right: 10px; padding: 5px; border: 1px solid #ccc; border-radius: 3px;"
                       onchange="handleColumnNameChange(this)">

                <!-- Column Info -->
                <span class="column-label" style="width: 150px; text-align: right; color: #6c757d; font-size: 0.8em; margin-right: 15px;">
                    ${isDefault ? 'Default' : 'Custom'} (${col.column_type})
                </span>

                <!-- Visibility Toggle -->
                <label style="margin-right: 15px; display: flex; align-items: center;">
                    Visible: <input type="checkbox" data-column="${col.column_name}" ${checked} class="column-visibility-toggle" onchange="handleColumnToggle(this)" style="margin-left: 5px;">
                </label>
                
                <!-- Delete Button (Only for non-default, non-visible columns) -->
                ${!isDefault && col.is_visible === 0 ? 
                    `<button class="delete-button" style="background-color: #ffc107; padding: 5px 10px; font-size: 0.9em;"
                             onclick="deleteColumn('${col.column_name}')">Reset Slot</button>`
                    : isDefault ?
                    `<i class="fa-solid fa-lock" style="color: var(--secondary-color);" title="Default columns cannot be deleted, only hidden."></i>`
                    :
                    `<button class="delete-button" style="background-color: #dc3545; padding: 5px 10px; font-size: 0.9em;"
                             onclick="deleteColumn('${col.column_name}')">Hide</button>`
                }
            </div>
        `;
    });
    
    html += `</div>`;
    html += `<button class="save-button" id="save-column-settings">Save All Changes & Order</button>`;
    
    contentArea.innerHTML = html;
    
    // Attach event listeners after rendering
    document.getElementById('save-column-settings').addEventListener('click', saveColumnSettings);
    setupDragAndDrop();
}

/**
 * Handles the column display name change and updates the global state.
 */
function handleColumnNameChange(input) {
    const columnName = input.dataset.column;
    const col = columnSettings.find(c => c.column_name === columnName);
    if (col) {
        col.display_name = input.value.trim();
    }
}

/**
 * Handles the checkbox toggle change and updates the global state.
 */
function handleColumnToggle(checkbox) {
    const columnName = checkbox.dataset.column;
    const isChecked = checkbox.checked;
    const col = columnSettings.find(c => c.column_name === columnName);
    
    if (col) {
        col.is_visible = isChecked ? 1 : 0;
        
        // Update button appearance immediately to reflect state
        const itemElement = checkbox.closest('.settings-list-item');
        const deleteButton = itemElement.querySelector('.delete-button');

        if (!col.is_default && deleteButton) {
            if (isChecked) {
                // Was reset/hidden, now visible again
                deleteButton.textContent = 'Hide';
                deleteButton.style.backgroundColor = '#dc3545';
                deleteButton.onclick = () => deleteColumn(col.column_name); // Re-assign delete action (hide)
            } else {
                // Now hidden, can be permanently reset/removed
                deleteButton.textContent = 'Reset Slot';
                deleteButton.style.backgroundColor = '#ffc107';
                deleteButton.onclick = () => deleteColumn(col.column_name); // Re-assign delete action (reset)
            }
        }
    }
}

/**
 * Sends a request to the backend to add a new generic column.
 */
function addNewColumn() {
    const nameInput = document.getElementById('new-column-name');
    const newName = nameInput.value.trim();
    
    if (!newName) {
        alert("Please enter a display name for the new column.");
        return;
    }

    fetch('/api/admin/columns/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ display_name: newName })
    })
    .then(response => {
        if (!response.ok) return response.json().then(err => { throw new Error(err.error || 'Failed to add column'); });
        return response.json();
    })
    .then(data => {
        alert(`New column "${data.display_name}" added!`);
        nameInput.value = '';
        fetchColumnSettings(); // Reload the UI
    })
    .catch(error => {
        alert('Error adding column: ' + error.message);
        console.error('Add column error:', error);
    });
}

/**
 * Sends a request to the backend to hide/reset a column.
 */
function deleteColumn(columnName) {
    const col = columnSettings.find(c => c.column_name === columnName);
    
    let confirmationMessage = '';
    if (col.is_default === 1) {
        confirmationMessage = `Are you sure you want to hide the default column "${col.display_name}"?`;
    } else if (col.is_visible === 1) {
        confirmationMessage = `Are you sure you want to hide the custom column "${col.display_name}"?`;
    } else {
        confirmationMessage = `Are you sure you want to permanently reset the custom field slot for "${col.display_name}"? Any data in this column will remain, but the header will be permanently removed/reset.`;
    }

    if (!confirm(confirmationMessage)) return;

    fetch(`/api/admin/columns/delete/${columnName}`, {
        method: 'DELETE'
    })
    .then(response => {
        if (!response.ok) return response.json().then(err => { throw new Error(err.error || 'Failed to delete column'); });
        return response.json();
    })
    .then(data => {
        alert(data.message);
        fetchColumnSettings(); // Reload the UI
    })
    .catch(error => {
        alert('Error deleting column: ' + error.message);
        console.error('Delete column error:', error);
    });
}


/**
 * Sends the updated column settings (including new order and visibility) to the backend.
 */
function saveColumnSettings() {
    const button = document.getElementById('save-column-settings');
    const originalText = button.textContent;
    button.textContent = 'Saving...';
    button.disabled = true;
    
    const columnListElement = document.getElementById('column-list');
    const updatedSettings = [];
    
    // 1. Determine the new order from the DOM
    Array.from(columnListElement.children).forEach((item, index) => {
        const columnName = item.dataset.column;
        const col = columnSettings.find(c => c.column_name === columnName);
        
        if (col) {
            // Update the state object with the current values from the DOM
            // Name might have changed in the input field
            const nameInput = item.querySelector('input[data-field="display_name"]');
            col.display_name = nameInput ? nameInput.value.trim() : col.display_name;
            
            // Visibility might have changed in the checkbox
            const visibilityToggle = item.querySelector('.column-visibility-toggle');
            col.is_visible = visibilityToggle ? (visibilityToggle.checked ? 1 : 0) : col.is_visible;
            
            // Set the new sort order
            col.sort_order = index + 1;
            
            updatedSettings.push(col);
        }
    });

    fetch('/api/admin/columns', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(updatedSettings) 
    })
    .then(response => {
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        return response.json();
    })
    .then(data => {
        button.textContent = 'Saved! ✅';
        setTimeout(() => {
            button.textContent = originalText;
            button.disabled = false;
            fetchColumnSettings(); // Reload to refresh sort order/state/buttons
        }, 2000);
    })
    .catch(error => {
        button.textContent = 'Error! ❌';
        console.error('Save failed:', error);
        setTimeout(() => {
            button.textContent = originalText;
            button.disabled = false;
        }, 3000);
    });
}


// --- Drag and Drop Logic ---

let dragSrcEl = null;

function handleDragStart(e) {
    dragSrcEl = this;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/html', this.innerHTML);
    this.classList.add('dragging');
}

function handleDragOver(e) {
    e.preventDefault(); 
    e.dataTransfer.dropEffect = 'move';
    return false;
}

function handleDragEnter(e) {
    this.classList.add('over');
}

function handleDragLeave(e) {
    this.classList.remove('over');
}

function handleDrop(e) {
    e.stopPropagation(); // Stops the browser from redirecting.
    
    if (dragSrcEl !== this) {
        // Swap the elements
        const list = dragSrcEl.parentNode;
        const targetIndex = Array.from(list.children).indexOf(this);
        const sourceIndex = Array.from(list.children).indexOf(dragSrcEl);
        
        if (sourceIndex < targetIndex) {
            list.insertBefore(dragSrcEl, this.nextSibling);
        } else {
            list.insertBefore(dragSrcEl, this);
        }
    }
    
    return false;
}

function handleDragEnd(e) {
    this.classList.remove('dragging');
    this.classList.remove('over');
    
    document.querySelectorAll('.settings-list-item').forEach(item => {
        item.classList.remove('over');
        item.classList.remove('dragging');
    });
}

function setupDragAndDrop() {
    const items = document.querySelectorAll('#column-list .settings-list-item');
    items.forEach(item => {
        item.addEventListener('dragstart', handleDragStart, false);
        item.addEventListener('dragenter', handleDragEnter, false);
        item.addEventListener('dragover', handleDragOver, false);
        item.addEventListener('dragleave', handleDragLeave, false);
        item.addEventListener('drop', handleDrop, false);
        item.addEventListener('dragend', handleDragEnd, false);
    });
}


// --- 2. Customize Data Model (Lookup CRUD) - UNCHANGED ---

// Define the configuration for all manageable lookup tables
const dataModelConfig = [
    { id: 'categories', name: 'Categories', id_field: 'cat_id', is_categorical: true, requires_status: true },
    { id: 'subcategories', name: 'Sub-Categories', id_field: 'scat_id', is_categorical: true, requires_status: true, requires_category: true },
    { id: 'projects', name: 'Projects', id_field: 'prj_id', is_categorical: true, requires_status: true },
    { id: 'lkp_status', name: 'Statuses', id_field: 'name', is_sortable: true }, 
    { id: 'lkp_stage', name: 'Stages', id_field: 'name', is_sortable: true },
    { id: 'lkp_priority', name: 'Priorities', id_field: 'name', is_sortable: true },
    { id: 'lkp_environment', name: 'Environments', id_field: 'name', requires_status: true }
];

function setupDataModelCustomization(contentArea) {
    contentArea.innerHTML = `<h3>Customize Data Model</h3>
        <p>Select a data model to manage its predefined values (CRUD).</p>
        <div id="data-model-selectors" style="margin-bottom: 15px;">
            ${dataModelConfig.map(config => 
                `<button class="admin-tab-button lookup-selector" 
                        data-table="${config.id}"
                        onclick="loadLookupTable('${config.id}')"
                        style="border-bottom-left-radius: 0; border-bottom-right-radius: 0;">
                    ${config.name}
                </button>`
            ).join('')}
        </div>
        <div id="lookup-table-container">
            <!-- Lookup table content goes here -->
        </div>
    `;
    loadLookupTable(currentLookupTable);
}

function loadLookupTable(tableName) {
    currentLookupTable = tableName;
    const container = document.getElementById('lookup-table-container');
    container.innerHTML = `<p>Loading ${tableName} data...</p>`;
    
    document.querySelectorAll('.lookup-selector').forEach(btn => {
        btn.classList.remove('active');
        if (btn.dataset.table === tableName) {
            btn.classList.add('active');
        }
    });

    fetch(`/api/data_model/${tableName}`)
        .then(response => response.json())
        .then(data => {
            if (data.error) throw new Error(data.error);
            renderLookupTable(tableName, data);
        })
        .catch(error => {
            container.innerHTML = `<p style="color:red;">Error loading ${tableName}: ${error.message}</p>`;
            console.error(`Error loading ${tableName}:`, error);
        });
}

function renderLookupTable(tableName, data) {
    const container = document.getElementById('lookup-table-container');
    const config = dataModelConfig.find(c => c.id === tableName);
    const idField = config.id_field;
    const itemType = config.name.slice(0, -1);

    let html = `<h4>Current ${config.name}</h4>`;

    const requiresStatus = config.requires_status;
    const isSortable = config.is_sortable;
    const requiresCategory = config.requires_category;

    html += `
        <div style="background-color: #e9f5ff; padding: 15px; border-radius: 4px; margin-bottom: 20px;">
            <h5>Add New ${itemType}</h5>
            
            <input type="text" id="${tableName}-new-name" placeholder="Name" style="padding: 8px; margin-right: 10px; border: 1px solid #ccc; border-radius: 4px;">
            
            ${requiresCategory ? `
                <select id="${tableName}-new-category" style="padding: 8px; margin-right: 10px; border: 1px solid #ccc; border-radius: 4px;">
                    <option value="">-- Select Parent Category --</option>
                    ${categoryLookups.map(c => `<option value="${c.cat_id}">${c.name}</option>`).join('')}
                </select>` : ''}

            ${requiresStatus ? `
                <select id="${tableName}-new-status" style="padding: 8px; margin-right: 10px; border: 1px solid #ccc; border-radius: 4px;">
                    <option value="Active">Active</option>
                    <option value="InActive">InActive</option>
                </select>` : ''}

            ${isSortable ? `
                <input type="number" id="${tableName}-new-sort" placeholder="Sort Order" value="99" style="width: 100px; padding: 8px; margin-right: 10px; border: 1px solid #ccc; border-radius: 4px;">` : ''}

            <button class="save-button" style="margin-top: 0; padding: 8px 15px; font-size: 1em;" 
                    onclick="createLookupItem('${tableName}', '${idField}')">Add</button>
        </div>
    `;

    html += `<table style="width: 100%; border-collapse: collapse; margin-top: 15px;">
        <thead>
            <tr style="background-color: #f0f0f0;">
                <th style="padding: 10px; border: 1px solid #ccc; text-align: left;">${idField.toUpperCase()}</th>
                <th style="padding: 10px; border: 1px solid #ccc; text-align: left;">Name</th>
                ${requiresCategory ? '<th style="padding: 10px; border: 1px solid #ccc; text-align: left;">Parent Category</th>' : ''}
                ${requiresStatus ? '<th style="padding: 10px; border: 1px solid #ccc; text-align: left;">Status</th>' : ''}
                ${isSortable ? '<th style="padding: 10px; border: 1px solid #ccc; text-align: left;">Sort</th>' : ''}
                <th style="padding: 10px; border: 1px solid #ccc; text-align: center;">Actions</th>
            </tr>
        </thead>
        <tbody>`;
    
    data.forEach(item => {
        const itemId = item[idField] || item.name; 
        
        html += `
            <tr id="row-${tableName}-${itemId}">
                <td style="padding: 10px; border: 1px solid #ccc; font-family: monospace;">${itemId}</td>
                <td style="padding: 10px; border: 1px solid #ccc;">
                    <input type="text" value="${item.name}" data-field="name" data-id="${itemId}" style="width: 90%; padding: 5px; border: 1px solid #eee; border-radius: 3px;">
                </td>

                ${requiresCategory ? 
                    `<td style="padding: 10px; border: 1px solid #ccc;">
                        <select data-field="category_id" data-id="${itemId}" style="padding: 5px; border: 1px solid #eee; border-radius: 3px;">
                            ${categoryLookups.map(c => 
                                `<option value="${c.cat_id}" ${item.category_id === c.cat_id ? 'selected' : ''}>${c.name}</option>`
                            ).join('')}
                        </select>
                    </td>` : ''}
                
                ${requiresStatus ? 
                    `<td style="padding: 10px; border: 1px solid #ccc;">
                        <select data-field="status" data-id="${itemId}" style="padding: 5px; border: 1px solid #eee; border-radius: 3px;">
                            <option value="Active" ${item.status === 'Active' ? 'selected' : ''}>Active</option>
                            <option value="InActive" ${item.status === 'InActive' ? 'selected' : ''}>InActive</option>
                        </select>
                    </td>` : ''}

                ${isSortable ? 
                    `<td style="padding: 10px; border: 1px solid #ccc;">
                        <input type="number" value="${item.sort_order}" data-field="sort_order" data-id="${itemId}" style="width: 80px; padding: 5px; border: 1px solid #eee; border-radius: 3px;">
                    </td>` : ''}
                
                <td style="padding: 10px; border: 1px solid #ccc; text-align: center;">
                    <button style="background-color: #007bff; color: white; border: none; padding: 5px 10px; cursor: pointer; margin-right: 5px; border-radius: 3px;" 
                            onclick="updateLookupItem('${tableName}', '${idField}', '${itemId}')">Update</button>
                    <button style="background-color: #dc3545; color: white; border: none; padding: 5px 10px; cursor: pointer; border-radius: 3px;" 
                            onclick="deleteLookupItem('${tableName}', '${idField}', '${itemId}')">Delete</button>
                </td>
            </tr>
        `;
    });

    html += `</tbody></table>`;
    container.innerHTML = html;
}

// CRUD: Create (Add button handler) - UNCHANGED
function createLookupItem(tableName, idField) {
    const nameInput = document.getElementById(`${tableName}-new-name`);
    const statusSelect = document.getElementById(`${tableName}-new-status`);
    const sortInput = document.getElementById(`${tableName}-new-sort`);
    const categorySelect = document.getElementById(`${tableName}-new-category`);

    if (!nameInput.value.trim()) {
        alert("Name cannot be empty.");
        return;
    }
    if (categorySelect && !categorySelect.value) {
        alert("Please select a Parent Category.");
        return;
    }
    
    const newItem = {
        name: nameInput.value,
        status: statusSelect ? statusSelect.value : undefined,
        sort_order: sortInput ? parseInt(sortInput.value) : undefined,
        category_id: categorySelect ? categorySelect.value : undefined
    };

    fetch(`/api/data_model/${tableName}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newItem)
    })
    .then(response => {
        if (!response.ok) return response.json().then(err => { throw new Error(err.error || 'Failed to create item'); });
        return response.json();
    })
    .then(() => {
        nameInput.value = '';
        if (statusSelect) statusSelect.value = 'Active';
        if (sortInput) sortInput.value = 99;
        if (categorySelect) categorySelect.value = '';
        loadLookupTable(tableName); 
    })
    .catch(error => {
        alert('Error creating item: ' + error.message);
        console.error('Create error:', error);
    });
}

// CRUD: Update (Update button handler) - UNCHANGED
function updateLookupItem(tableName, idField, itemId) {
    const row = document.getElementById(`row-${tableName}-${itemId}`);
    const name = row.querySelector(`input[data-field="name"]`).value;
    const statusElement = row.querySelector(`select[data-field="status"]`);
    const sortElement = row.querySelector(`input[data-field="sort_order"]`);
    const categoryElement = row.querySelector(`select[data-field="category_id"]`);

    const updatedItem = { 
        name, 
        status: statusElement ? statusElement.value : undefined,
        sort_order: sortElement ? parseInt(sortElement.value) : undefined,
        category_id: categoryElement ? categoryElement.value : undefined
    };

    fetch(`/api/data_model/${tableName}/${itemId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedItem)
    })
    .then(response => {
        if (!response.ok) return response.json().then(err => { throw new Error(err.error || 'Failed to update item'); });
        alert('Item updated successfully! Reloading...');
        loadLookupTable(tableName); 
    })
    .catch(error => {
        alert('Error updating item: ' + error.message);
        console.error('Update error:', error);
    });
}

// CRUD: Delete (Delete button handler) - UNCHANGED
function deleteLookupItem(tableName, idField, itemId) {
    if (!confirm(`Are you sure you want to delete this item (${itemId})? This action cannot be undone.`)) return;

    fetch(`/api/data_model/${tableName}/${itemId}`, {
        method: 'DELETE'
    })
    .then(response => {
        if (!response.ok) return response.json().then(err => { throw new Error(err.error || 'Failed to delete item'); });
        
        document.getElementById(`row-${tableName}-${itemId}`).remove();
        alert('Item deleted successfully!');
        if (tableName === 'categories') {
            loadLookupTable(tableName); 
        }
    })
    .catch(error => {
        alert('Error deleting item: ' + error.message);
        console.error('Delete error:', error);
    });
}