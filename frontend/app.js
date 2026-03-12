// Theme Check on Load
if (localStorage.getItem('theme') === 'dark' || (!('theme' in localStorage) && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
    document.documentElement.classList.add('dark');
} else {
    document.documentElement.classList.remove('dark');
}

const API_URL = '/api';
let allTasks = [];
let allProjects = [];
let isLoginMode = true; // Track auth form mode

document.addEventListener('DOMContentLoaded', () => {
    console.log("TaskFlow Frontend Loaded");
    setupAuthEvents();
    setupThemeToggle();
    setupModalEvents();
    setupDragAndDrop();
    setupFilters();

    const token = localStorage.getItem('token');
    if (token) {
        showApp();
    } else {
        showAuth();
    }
});

function setupThemeToggle() {
    const themeToggleBtn = document.getElementById('theme-toggle');
    if (themeToggleBtn) {
        themeToggleBtn.addEventListener('click', () => {
            if (document.documentElement.classList.contains('dark')) {
                document.documentElement.classList.remove('dark');
                localStorage.setItem('theme', 'light');
            } else {
                document.documentElement.classList.add('dark');
                localStorage.setItem('theme', 'dark');
            }
        });
    }
}

async function authenticatedFetch(url, options = {}) {
    const token = localStorage.getItem('token');
    if (!token) {
        showAuth();
        throw new Error("No authentication token found");
    }

    const headers = {
        'Authorization': `Bearer ${token}`,
        ...options.headers
    };

    const response = await fetch(url, { ...options, headers });

    if (response.status === 401) {
        // Token expired or invalid
        localStorage.removeItem('token');
        showAuth();
        throw new Error("Unauthorized");
    }

    if (!response.ok && response.status !== 401) {
        const errorText = await response.text();
        console.error(`API Error ${response.status} on ${url}:`, errorText);
        // We do not throw here to allow caller to handle, or we can throw the cloned response
        // But for backwards compatibility, original code threw generic errors from caller
        // We'll let caller handle !response.ok
    }
    return response;
}

function showAuth() {
    document.getElementById('app-container').classList.add('hidden');
    document.getElementById('auth-container').classList.remove('hidden');
}

function showApp() {
    document.getElementById('auth-container').classList.add('hidden');
    document.getElementById('app-container').classList.remove('hidden');
    // Load app data once authenticated
    fetchProjects();
    fetchTasks();
}

function setupAuthEvents() {
    const authForm = document.getElementById('auth-form');
    const authToggleBtn = document.getElementById('auth-toggle-mode-btn');
    const authTitle = document.getElementById('auth-title');
    const authSubmitBtn = document.getElementById('auth-submit-btn');
    const authError = document.getElementById('auth-error');
    const logoutBtn = document.getElementById('logout-btn');

    if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
            localStorage.removeItem('token');
            showAuth();
        });
    }

    if (authToggleBtn) {
        authToggleBtn.addEventListener('click', () => {
            isLoginMode = !isLoginMode;
            authTitle.textContent = isLoginMode ? 'Login to TaskFlow' : 'Create an Account';
            authSubmitBtn.textContent = isLoginMode ? 'Login' : 'Register';
            authToggleBtn.textContent = isLoginMode ? 'Need an account? Register' : 'Already have an account? Login';
            authError.classList.add('hidden'); // Clear errors on toggle
        });
    }

    if (authForm) {
        authForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            authError.classList.add('hidden');
            const username = document.getElementById('auth-username').value;
            const password = document.getElementById('auth-password').value;

            try {
                if (isLoginMode) {
                    await login(username, password);
                } else {
                    await register(username, password);
                }
            } catch (error) {
                console.error("Auth error:", error);
                authError.textContent = error.message;
                authError.classList.remove('hidden');
            }
        });
    }
}

async function login(username, password) {
    const formData = new FormData();
    formData.append('username', username);
    formData.append('password', password);

    const response = await fetch(`${API_URL}/login`, {
        method: 'POST',
        body: formData
    });

    if (!response.ok) {
        throw new Error(response.status === 401 ? 'Incorrect username or password.' : 'Failed to login.');
    }

    const data = await response.json();
    localStorage.setItem('token', data.access_token);
    document.getElementById('auth-form').reset();
    showApp();
}

async function register(username, password) {
    const response = await fetch(`${API_URL}/register`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ username, password })
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.detail || 'Registration failed. Username might be taken.');
    }

    // Auto-login after successful registration
    await login(username, password);
}

async function fetchTasks() {
    try {
        const response = await authenticatedFetch(`${API_URL}/tasks/`);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const tasks = await response.json();
        allTasks = tasks;
        applyFilters(); // Render with current filters applied
    } catch (error) {
        console.error("Could not fetch tasks:", error);
    }
}

function renderTasks(tasks) {
    // Get column containers
    const todoColumn = document.getElementById('column-todo');
    const inProgressColumn = document.getElementById('column-in_progress');
    const doneColumn = document.getElementById('column-done');

    // Get count badges
    const todoCount = document.getElementById('todo-count');
    const inProgressCount = document.getElementById('inprogress-count');
    const doneCount = document.getElementById('done-count');

    // Clear existing content
    todoColumn.innerHTML = '';
    inProgressColumn.innerHTML = '';
    doneColumn.innerHTML = '';

    let counts = {
        'TODO': 0,
        'IN_PROGRESS': 0,
        'DONE': 0
    };

    tasks.forEach(task => {
        const card = document.createElement('div');
        card.className = "bg-white dark:bg-gray-800 p-3 rounded shadow-sm border border-gray-100 dark:border-gray-700 hover:shadow-md transition cursor-pointer flex flex-col gap-2";
        card.draggable = true;
        card.dataset.taskId = task.id;

        card.addEventListener('dragstart', (e) => {
            e.dataTransfer.setData('text/plain', task.id);
            e.dataTransfer.effectAllowed = 'move';
        });

        // Priority colors mapping
        let priorityColor = "bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300";
        if (task.priority === "LOW") priorityColor = "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300";
        if (task.priority === "MEDIUM") priorityColor = "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300";
        if (task.priority === "HIGH") priorityColor = "bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-300";
        if (task.priority === "CRITICAL") priorityColor = "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300";

        // Format due date if exists
        let dueDateHtml = '';
        if (task.due_date) {
            const dateObj = new Date(task.due_date);
            const dateStr = dateObj.toLocaleDateString();
            dueDateHtml = `<div class="text-xs text-gray-500 dark:text-gray-400 mt-1 flex items-center">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                ${dateStr}
            </div>`;
        }

        card.innerHTML = `
            <div class="flex justify-between items-start">
                <h3 class="font-semibold text-gray-800 dark:text-gray-100 text-sm">${task.title}</h3>
                <div class="flex gap-1 items-center">
                    <span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${priorityColor} mr-1">${task.priority}</span>
                    <button class="text-gray-400 hover:text-blue-500 dark:hover:text-blue-400 transition" onclick="openEditModal(${task.id})" title="Edit Task">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                        </svg>
                    </button>
                    <button class="text-gray-400 hover:text-red-500 dark:hover:text-red-400 transition" onclick="deleteTask(${task.id})" title="Delete Task">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                    </button>
                </div>
            </div>
            ${task.description ? `<p class="text-xs text-gray-600 dark:text-gray-400 line-clamp-2">${task.description}</p>` : ''}
            ${dueDateHtml}
        `;

        if (task.status === 'TODO') {
            todoColumn.appendChild(card);
            counts.TODO++;
        } else if (task.status === 'IN_PROGRESS') {
            inProgressColumn.appendChild(card);
            counts.IN_PROGRESS++;
        } else if (task.status === 'DONE') {
            doneColumn.appendChild(card);
            counts.DONE++;
        }
    });

    // Update counts
    if (todoCount) todoCount.textContent = counts.TODO;
    if (inProgressCount) inProgressCount.textContent = counts.IN_PROGRESS;
    if (doneCount) doneCount.textContent = counts.DONE;
}

async function fetchProjects() {
    try {
        const response = await authenticatedFetch(`${API_URL}/projects/`);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        const projects = await response.json();
        allProjects = projects;

        const dataList = document.getElementById('project-list');
        const projectFilter = document.getElementById('project-filter');

        if (dataList) dataList.innerHTML = '';
        if (projectFilter) projectFilter.innerHTML = '<option value="All">All Projects</option>';

        projects.forEach(project => {
            if (dataList) {
                const option = document.createElement('option');
                option.value = project.name;
                dataList.appendChild(option);
            }
            if (projectFilter) {
                const filterOption = document.createElement('option');
                filterOption.value = project.id;
                filterOption.textContent = project.name;
                projectFilter.appendChild(filterOption);
            }
        });
    } catch (error) {
        console.error("Could not fetch projects:", error);
    }
}

// Helper to get or create a project by name
async function getOrCreateProject(projectName) {
    if (!projectName || projectName.trim() === '') return null;

    // Check if it already exists (case-insensitive)
    const existing = allProjects.find(p => p.name.toLowerCase() === projectName.trim().toLowerCase());
    if (existing) return existing.id;

    // Create new on the fly
    try {
        const response = await authenticatedFetch(`${API_URL}/projects/`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: projectName.trim() })
        });
        if (!response.ok) {
            const errBody = await response.text();
            throw new Error(`Failed to create project: ${response.status} - ${errBody}`);
        }

        await fetchProjects(); // Refresh global projects list
        const newProject = allProjects.find(p => p.name.toLowerCase() === projectName.trim().toLowerCase());
        return newProject ? newProject.id : null;
    } catch (error) {
        console.error("Error auto-creating project:", error);
        return null; // Return null to let the form validation handle it or fail gracefully
    }
}

function setupModalEvents() {
    const modal = document.getElementById('task-modal');
    const openBtn = document.getElementById('add-task-btn');
    const closeBtn = document.getElementById('close-modal-btn');
    const cancelBtn = document.getElementById('cancel-modal-btn');
    const submitBtn = document.getElementById('submit-task-btn');
    const form = document.getElementById('new-task-form');

    const openModal = () => {
        console.log('Task button clicked');
        if (modal) {
            modal.classList.remove('hidden');
            modal.classList.add('flex');
        } else {
            console.error('Task modal element not found!');
        }
    };

    const closeModal = () => {
        if (modal) {
            modal.classList.remove('flex');
            modal.classList.add('hidden');
        }
        if (form) form.reset();
    };

    if (openBtn) openBtn.addEventListener('click', openModal);
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    if (cancelBtn) cancelBtn.addEventListener('click', closeModal);

    if (submitBtn) submitBtn.addEventListener('click', async () => {
        if (!form.checkValidity()) {
            form.reportValidity();
            return;
        }

        const projectInputName = document.getElementById('task-project').value;
        const projectId = await getOrCreateProject(projectInputName);

        if (!projectId) {
            alert("Please provide a valid project name.");
            return;
        }

        const taskData = {
            title: document.getElementById('task-title').value,
            description: document.getElementById('task-desc').value || null,
            project_id: projectId,
            priority: document.getElementById('task-priority').value,
            status: document.getElementById('task-status').value,
        };

        const startDate = document.getElementById('task-start').value;
        if (startDate) taskData.start_date = new Date(startDate).toISOString();

        const dueDate = document.getElementById('task-due').value;
        if (dueDate) taskData.due_date = new Date(dueDate).toISOString();

        try {
            const response = await authenticatedFetch(`${API_URL}/tasks/`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(taskData)
            });

            if (!response.ok) {
                const errBody = await response.text();
                throw new Error(`HTTP error! status: ${response.status} - ${errBody}`);
            }

            closeModal();
            fetchTasks(); // Refresh board
        } catch (error) {
            console.error("Error creating task:", error);
            alert(`Failed to create task (Check Console).`);
        }
    });

    // --- Project Modal ---
    const projectModal = document.getElementById('project-modal');
    const openProjectBtn = document.getElementById('add-project-btn');
    const closeProjectBtn = document.getElementById('close-project-modal-btn');
    const cancelProjectBtn = document.getElementById('cancel-project-modal-btn');
    const submitProjectBtn = document.getElementById('submit-project-btn');
    const projectForm = document.getElementById('new-project-form');

    const openProjectModal = () => {
        console.log('Project button clicked');
        if (projectModal) {
            projectModal.classList.remove('hidden');
            projectModal.classList.add('flex');
        } else {
            console.error('Project modal element not found!');
        }
    };
    const closeProjectModal = () => {
        if (projectModal) {
            projectModal.classList.remove('flex');
            projectModal.classList.add('hidden');
        }
        if (projectForm) projectForm.reset();
    };

    if (openProjectBtn) openProjectBtn.addEventListener('click', openProjectModal);
    if (closeProjectBtn) closeProjectBtn.addEventListener('click', closeProjectModal);
    if (cancelProjectBtn) cancelProjectBtn.addEventListener('click', closeProjectModal);

    if (submitProjectBtn) submitProjectBtn.addEventListener('click', async () => {
        if (!projectForm.checkValidity()) {
            projectForm.reportValidity();
            return;
        }

        const projectData = {
            name: document.getElementById('project-name').value,
            description: document.getElementById('project-desc').value || null,
        };

        try {
            const response = await authenticatedFetch(`${API_URL}/projects/`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(projectData)
            });

            if (!response.ok) {
                const errBody = await response.text();
                throw new Error(`HTTP error! status: ${response.status} - ${errBody}`);
            }

            closeProjectModal();
            alert('Project created successfully!');
            fetchProjects(); // Refresh project dropdown
        } catch (error) {
            console.error("Error creating project:", error);
            alert(`Failed to create project (Check Console).`);
        }
    });

    // --- Edit Task Modal ---
    const editModal = document.getElementById('edit-task-modal');
    const closeEditBtn = document.getElementById('close-edit-modal-btn');
    const cancelEditBtn = document.getElementById('cancel-edit-modal-btn');
    const submitEditBtn = document.getElementById('submit-edit-task-btn');
    const editForm = document.getElementById('edit-task-form');

    const closeEditModal = () => {
        if (editModal) {
            editModal.classList.remove('flex');
            editModal.classList.add('hidden');
        }
        if (editForm) editForm.reset();
    };

    if (closeEditBtn) closeEditBtn.addEventListener('click', closeEditModal);
    if (cancelEditBtn) cancelEditBtn.addEventListener('click', closeEditModal);

    if (submitEditBtn) {
        submitEditBtn.addEventListener('click', async () => {
            if (!editForm.checkValidity()) {
                editForm.reportValidity();
                return;
            }

            const taskId = document.getElementById('edit-task-id').value;
            const projectInputName = document.getElementById('edit-task-project').value;
            const projectId = await getOrCreateProject(projectInputName);

            if (!projectId) {
                alert("Please provide a valid project name.");
                return;
            }

            const taskData = {
                title: document.getElementById('edit-task-title').value,
                description: document.getElementById('edit-task-desc').value || null,
                project_id: projectId,
                priority: document.getElementById('edit-task-priority').value,
                status: document.getElementById('edit-task-status').value,
            };

            const startDate = document.getElementById('edit-task-start').value;
            if (startDate) taskData.start_date = new Date(startDate).toISOString();

            const dueDate = document.getElementById('edit-task-due').value;
            if (dueDate) taskData.due_date = new Date(dueDate).toISOString();

            try {
                const response = await authenticatedFetch(`${API_URL}/tasks/${taskId}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(taskData)
                });

                if (!response.ok) {
                    const errBody = await response.text();
                    throw new Error(`HTTP error! status: ${response.status} - ${errBody}`);
                }

                closeEditModal();
                fetchTasks(); // Refresh board
            } catch (error) {
                console.error("Error updating task:", error);
                alert(`Failed to update task (Check Console).`);
            }
        });
    }
}

function setupDragAndDrop() {
    const columns = [
        { id: 'column-todo', status: 'TODO' },
        { id: 'column-in_progress', status: 'IN_PROGRESS' },
        { id: 'column-done', status: 'DONE' }
    ];

    columns.forEach(col => {
        const columnEl = document.getElementById(col.id);
        if (!columnEl) return;

        columnEl.addEventListener('dragover', (e) => {
            e.preventDefault(); // allow drop
            e.dataTransfer.dropEffect = 'move';
        });

        columnEl.addEventListener('drop', async (e) => {
            e.preventDefault();
            const taskIdStr = e.dataTransfer.getData('text/plain');
            if (!taskIdStr) return;
            const taskId = parseInt(taskIdStr);

            const task = allTasks.find(t => t.id === taskId);
            if (!task) return;

            const oldStatus = task.status;
            const newStatus = col.status;

            if (oldStatus === newStatus) return;

            // Optimistic UI update
            const cardEl = document.querySelector(`[data-task-id="${taskId}"]`);
            if (cardEl) {
                columnEl.appendChild(cardEl);
                // Ideally, update counts visually right here as well, 
                // but fetchTasks will complete shortly and rebuild it completely.
            }

            const taskData = {
                title: task.title,
                description: task.description,
                project_id: task.project_id,
                priority: task.priority,
                status: newStatus
            };

            if (task.start_date) taskData.start_date = task.start_date;
            if (task.due_date) taskData.due_date = task.due_date;

            try {
                const response = await authenticatedFetch(`${API_URL}/tasks/${taskId}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(taskData)
                });

                if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);

                fetchTasks(); // Sync with server completely
            } catch (error) {
                console.error("Error moving task:", error);
                alert("Failed to move task. Reverting...");
                fetchTasks(); // Revert boarding to server state
            }
        });
    });
}

function setupFilters() {
    const searchInput = document.getElementById('search-input');
    const priorityFilter = document.getElementById('priority-filter');
    const projectFilter = document.getElementById('project-filter');
    const deleteProjectBtn = document.getElementById('delete-project-btn');

    if (searchInput) searchInput.addEventListener('input', applyFilters);
    if (priorityFilter) priorityFilter.addEventListener('change', applyFilters);
    if (projectFilter) projectFilter.addEventListener('change', applyFilters);

    if (deleteProjectBtn) {
        deleteProjectBtn.addEventListener('click', async () => {
            if (!projectFilter || projectFilter.value === 'All') {
                return; // Do nothing or show alert if needed
            }

            const projectId = projectFilter.value;

            if (confirm('Are you sure you want to delete this project? All associated tasks will also be deleted or orphaned.')) {
                try {
                    const response = await authenticatedFetch(`${API_URL}/projects/${projectId}`, { method: 'DELETE' });
                    if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);

                    projectFilter.value = 'All';
                    await fetchProjects();
                    await fetchTasks();
                } catch (error) {
                    console.error("Error deleting project:", error);
                    alert("Failed to delete project.");
                }
            }
        });
    }
}

function applyFilters() {
    const searchInput = document.getElementById('search-input');
    const priorityFilter = document.getElementById('priority-filter');
    const projectFilter = document.getElementById('project-filter');

    if (!searchInput || !priorityFilter) {
        renderTasks(allTasks);
        return;
    }

    const searchText = searchInput.value.toLowerCase();
    const priority = priorityFilter.value;
    const projectId = projectFilter ? projectFilter.value : 'All';

    const filteredTasks = allTasks.filter(task => {
        const matchesSearch = task.title.toLowerCase().includes(searchText) ||
            (task.description && task.description.toLowerCase().includes(searchText));
        const matchesPriority = priority === 'All' || task.priority === priority;
        const matchesProject = projectId === 'All' || task.project_id === parseInt(projectId);

        return matchesSearch && matchesPriority && matchesProject;
    });

    renderTasks(filteredTasks);
}

// Global Task Functions
window.deleteTask = async function (taskId) {
    if (confirm('Are you sure you want to delete this task?')) {
        try {
            const response = await authenticatedFetch(`${API_URL}/tasks/${taskId}`, { method: 'DELETE' });
            if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
            fetchTasks();
        } catch (error) {
            console.error("Error deleting task:", error);
            alert("Failed to delete task.");
        }
    }
};

window.openEditModal = function (taskId) {
    const task = allTasks.find(t => t.id === taskId);
    if (!task) return;

    document.getElementById('edit-task-id').value = task.id;
    document.getElementById('edit-task-title').value = task.title;
    document.getElementById('edit-task-desc').value = task.description || '';

    // Find the project name from the global allProjects array to populate the input
    const project = allProjects.find(p => p.id === task.project_id);
    document.getElementById('edit-task-project').value = project ? project.name : '';

    document.getElementById('edit-task-priority').value = task.priority;
    document.getElementById('edit-task-status').value = task.status;

    // Adjust logic to correctly set datetime-local strings
    const toLocalDateTime = (dateStr) => {
        const d = new Date(dateStr);
        d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
        return d.toISOString().slice(0, 16);
    };

    if (task.start_date) {
        document.getElementById('edit-task-start').value = toLocalDateTime(task.start_date);
    } else {
        document.getElementById('edit-task-start').value = '';
    }

    if (task.due_date) {
        document.getElementById('edit-task-due').value = toLocalDateTime(task.due_date);
    } else {
        document.getElementById('edit-task-due').value = '';
    }

    const editModal = document.getElementById('edit-task-modal');
    if (editModal) {
        editModal.classList.remove('hidden');
        editModal.classList.add('flex');
    }
};
