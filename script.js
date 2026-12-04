/* ============================================================
   script.js — Homework Buddy (localStorage version)
   All data stored in browser local storage
============================================================ */

// ---- Global State ------------------------------------------
let allHomework = [];
let currentView = 'dashboard';
let editingHomeworkId = null;
let filters = {
    search: '',
    subject: '',
    status: '',
    sortBy: 'dueDate'
};

// ---- localStorage Helper -----------------------------------
const STORAGE_KEY = 'homeworkBuddyData';

function saveToLocalStorage() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(allHomework));
        return true;
    } catch (err) {
        console.error('Failed to save to localStorage:', err);
        return false;
    }
}

function loadFromLocalStorage() {
    try {
        const data = localStorage.getItem(STORAGE_KEY);
        return data ? JSON.parse(data) : [];
    } catch (err) {
        console.error('Failed to load from localStorage:', err);
        return [];
    }
}

function generateId() {
    return 'hw_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
}

// ---- Initialize App ----------------------------------------
document.addEventListener('DOMContentLoaded', () => {
    initializeApp();
    attachEventListeners();
    loadTheme();
});

function initializeApp() {
    setDefaultDates();
    allHomework = loadFromLocalStorage();
    renderCurrentView();
}

// ---- CRUD Operations ---------------------------------------
function addHomework(homeworkData) {
    const submitBtn = document.getElementById('submitBtn');
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i><span>Saving...</span>';

    const newHomework = {
        id: generateId(),
        ...homeworkData,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
    };

    allHomework.push(newHomework);

    if (saveToLocalStorage()) {
        renderCurrentView();
        showToast('Homework added successfully!', 'success');
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<i class="fas fa-save"></i><span>Save Homework</span>';
        return true;
    } else {
        allHomework.pop(); // rollback
        showToast('Failed to save homework', 'error');
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<i class="fas fa-save"></i><span>Save Homework</span>';
        return false;
    }
}

function updateHomework(id, updates) {
    const index = allHomework.findIndex(hw => hw.id === id);
    if (index === -1) return false;

    allHomework[index] = {
        ...allHomework[index],
        ...updates,
        updated_at: new Date().toISOString()
    };

    if (saveToLocalStorage()) {
        renderCurrentView();
        showToast('Homework updated successfully!', 'success');
        return true;
    } else {
        showToast('Failed to update homework', 'error');
        return false;
    }
}

function deleteHomework(id) {
    if (!confirm('Are you sure you want to delete this homework?')) return;

    const index = allHomework.findIndex(hw => hw.id === id);
    if (index === -1) return;

    allHomework.splice(index, 1);

    if (saveToLocalStorage()) {
        renderCurrentView();
        showToast('Homework deleted successfully!', 'success');
    } else {
        showToast('Failed to delete homework', 'error');
    }
}

function toggleComplete(id) {
    const homework = allHomework.find(hw => hw.id === id);
    if (!homework) return;

    const newStatus = homework.status === 'Completed' ? 'Pending' : 'Completed';
    updateHomework(id, { status: newStatus });
}

// ---- Render Views ------------------------------------------
function renderCurrentView() {
    const viewMap = {
        'dashboard': renderDashboard,
        'all': () => renderHomeworkList(),
        'today': () => renderHomeworkList('today'),
        'upcoming': () => renderHomeworkList('upcoming'),
        'pending': () => renderHomeworkList('pending'),
        'completed': () => renderHomeworkList('completed'),
        'overdue': () => renderHomeworkList('overdue')
    };

    const renderFn = viewMap[currentView];
    if (renderFn) renderFn();
}

function renderDashboard() {
    document.getElementById('dashboardView').classList.add('active');
    document.getElementById('homeworkListView').classList.remove('active');

    const stats = calculateStats();

    document.getElementById('totalCount').textContent = stats.total;
    document.getElementById('pendingCount').textContent = stats.pending;
    document.getElementById('completedCount').textContent = stats.completed;
    document.getElementById('overdueCount').textContent = stats.overdue;
    document.getElementById('todayCount').textContent = stats.today;
    document.getElementById('completionPercentage').textContent = stats.completionPct + '%';

    const progressFill = document.getElementById('progressFill');
    const progressText = document.getElementById('progressText');
    progressFill.style.width = stats.completionPct + '%';
    progressText.textContent = stats.completionPct + '%';

    renderSubjectProgress(stats.bySubject);
}

function renderSubjectProgress(subjectData) {
    const container = document.getElementById('subjectProgressContainer');

    if (Object.keys(subjectData).length === 0) {
        container.innerHTML = '<p class="text-muted">No homework data yet.</p>';
        return;
    }

    container.innerHTML = Object.entries(subjectData)
        .map(([subject, data]) => {
            const pct = data.total > 0 ? Math.round((data.completed / data.total) * 100) : 0;
            return `
                <div class="subject-card">
                    <div class="subject-card-header">
                        <span class="subject-card-name">${subject}</span>
                        <span class="subject-card-pct">${pct}%</span>
                    </div>
                    <div class="subject-bar">
                        <div class="subject-bar-fill" style="width: ${pct}%"></div>
                    </div>
                    <div class="subject-card-stats">
                        <span class="subject-stat">
                            <strong>${data.completed}</strong> / ${data.total} completed
                        </span>
                    </div>
                </div>
            `;
        })
        .join('');
}

function renderHomeworkList(category = 'all') {
    document.getElementById('dashboardView').classList.remove('active');
    document.getElementById('homeworkListView').classList.add('active');

    let filtered = filterAndSortHomework(category);

    const container = document.getElementById('homeworkCardsContainer');
    const emptyState = document.getElementById('emptyState');

    if (filtered.length === 0) {
        container.innerHTML = '';
        emptyState.style.display = 'flex';
        return;
    }

    emptyState.style.display = 'none';
    container.innerHTML = filtered.map(hw => createHomeworkCard(hw)).join('');
}

function createHomeworkCard(hw) {
    const daysInfo = getDaysRemaining(hw.due_date, hw.status);
    const priorityClass = `priority-${hw.priority.toLowerCase()}`;
    const overdueClass = daysInfo.isOverdue && hw.status !== 'Completed' ? 'overdue' : '';
    const completedClass = hw.status === 'Completed' ? 'completed' : '';

    return `
        <div class="hw-card ${priorityClass} ${overdueClass} ${completedClass}" data-id="${hw.id}">
            <div class="hw-card-header">
                <h3 class="hw-card-title">${escapeHtml(hw.title)}</h3>
            </div>

            <div class="hw-card-badges">
                <span class="badge badge-subject">
                    <i class="fas fa-book"></i>
                    ${hw.subject}
                </span>
                <span class="badge badge-priority-${hw.priority.toLowerCase()}">
                    ${hw.priority}
                </span>
                <span class="badge badge-status-${hw.status.toLowerCase().replace(' ', '-')}">
                    ${hw.status}
                </span>
            </div>

            ${hw.description ? `
                <p class="hw-card-description">${escapeHtml(hw.description)}</p>
            ` : ''}

            <div class="hw-card-dates">
                <div class="hw-date-row">
                    <i class="fas fa-calendar-plus"></i>
                    <span>Assigned: ${formatDate(hw.assigned_date)}</span>
                </div>
                <div class="hw-date-row">
                    <i class="fas fa-calendar-check"></i>
                    <span>Due: ${formatDate(hw.due_date)}</span>
                    <span class="days-remaining ${daysInfo.class}">
                        ${daysInfo.text}
                    </span>
                </div>
            </div>

            <div class="hw-card-actions">
                <button class="btn btn-sm btn-success" onclick="toggleComplete('${hw.id}')">
                    <i class="fas fa-${hw.status === 'Completed' ? 'undo' : 'check'}"></i>
                    <span>${hw.status === 'Completed' ? 'Undo' : 'Complete'}</span>
                </button>
                <button class="btn btn-sm btn-primary" onclick="openEditModal('${hw.id}')">
                    <i class="fas fa-edit"></i>
                    <span>Edit</span>
                </button>
                <button class="btn btn-sm btn-danger" onclick="deleteHomework('${hw.id}')">
                    <i class="fas fa-trash"></i>
                    <span>Delete</span>
                </button>
            </div>
        </div>
    `;
}

// ---- Filter and Sort ---------------------------------------
function filterAndSortHomework(category) {
    let filtered = [...allHomework];

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    switch (category) {
        case 'today':
            filtered = filtered.filter(hw => {
                const due = new Date(hw.due_date);
                due.setHours(0, 0, 0, 0);
                return due.getTime() === today.getTime();
            });
            break;
        case 'upcoming':
            filtered = filtered.filter(hw => {
                const due = new Date(hw.due_date);
                due.setHours(0, 0, 0, 0);
                return due > today && hw.status !== 'Completed';
            });
            break;
        case 'pending':
            filtered = filtered.filter(hw => hw.status === 'Pending' || hw.status === 'In Progress');
            break;
        case 'completed':
            filtered = filtered.filter(hw => hw.status === 'Completed');
            break;
        case 'overdue':
            filtered = filtered.filter(hw => {
                const due = new Date(hw.due_date);
                due.setHours(0, 0, 0, 0);
                return due < today && hw.status !== 'Completed';
            });
            break;
    }

    if (filters.search) {
        const search = filters.search.toLowerCase();
        filtered = filtered.filter(hw =>
            hw.title.toLowerCase().includes(search) ||
            hw.subject.toLowerCase().includes(search) ||
            (hw.description && hw.description.toLowerCase().includes(search))
        );
    }

    if (filters.subject) {
        filtered = filtered.filter(hw => hw.subject === filters.subject);
    }

    if (filters.status) {
        filtered = filtered.filter(hw => hw.status === filters.status);
    }

    filtered.sort((a, b) => {
        switch (filters.sortBy) {
            case 'dueDate':
                return new Date(a.due_date) - new Date(b.due_date);
            case 'priority':
                const priorityOrder = { 'High': 0, 'Medium': 1, 'Low': 2 };
                return priorityOrder[a.priority] - priorityOrder[b.priority];
            case 'subject':
                return a.subject.localeCompare(b.subject);
            case 'createdAt':
                return new Date(b.created_at) - new Date(a.created_at);
            default:
                return 0;
        }
    });

    return filtered;
}

// ---- Statistics Calculation --------------------------------
function calculateStats() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const stats = {
        total: allHomework.length,
        pending: 0,
        completed: 0,
        overdue: 0,
        today: 0,
        completionPct: 0,
        bySubject: {}
    };

    allHomework.forEach(hw => {
        if (hw.status === 'Completed') {
            stats.completed++;
        } else if (hw.status === 'Pending' || hw.status === 'In Progress') {
            stats.pending++;
        }

        const due = new Date(hw.due_date);
        due.setHours(0, 0, 0, 0);
        if (due < today && hw.status !== 'Completed') {
            stats.overdue++;
        }

        if (due.getTime() === today.getTime()) {
            stats.today++;
        }

        if (!stats.bySubject[hw.subject]) {
            stats.bySubject[hw.subject] = { total: 0, completed: 0 };
        }
        stats.bySubject[hw.subject].total++;
        if (hw.status === 'Completed') {
            stats.bySubject[hw.subject].completed++;
        }
    });

    stats.completionPct = stats.total > 0
        ? Math.round((stats.completed / stats.total) * 100)
        : 0;

    return stats;
}

// ---- Helper Functions --------------------------------------
function getDaysRemaining(dueDate, status) {
    const due = new Date(dueDate);
    const today = new Date();
    due.setHours(0, 0, 0, 0);
    today.setHours(0, 0, 0, 0);

    const diffTime = due - today;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (status === 'Completed') {
        return { text: 'Completed', class: 'done', isOverdue: false };
    }

    if (diffDays < 0) {
        return {
            text: `${Math.abs(diffDays)} day${Math.abs(diffDays) !== 1 ? 's' : ''} overdue`,
            class: 'overdue',
            isOverdue: true
        };
    } else if (diffDays === 0) {
        return { text: 'Due today', class: 'today', isOverdue: false };
    } else if (diffDays === 1) {
        return { text: 'Due tomorrow', class: 'upcoming', isOverdue: false };
    } else {
        return { text: `${diffDays} days left`, class: 'upcoming', isOverdue: false };
    }
}

function formatDate(dateStr) {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
    });
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function setDefaultDates() {
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('assignedDate').value = today;

    const nextWeek = new Date();
    nextWeek.setDate(nextWeek.getDate() + 7);
    document.getElementById('dueDate').value = nextWeek.toISOString().split('T')[0];
}

// ---- Modal Management --------------------------------------
function openAddModal() {
    editingHomeworkId = null;
    document.getElementById('modalTitle').textContent = 'Add Homework';
    document.getElementById('homeworkForm').reset();
    setDefaultDates();
    document.getElementById('status').value = 'Pending';
    document.getElementById('homeworkModal').classList.add('open');
}

function openEditModal(id) {
    const homework = allHomework.find(hw => hw.id === id);
    if (!homework) return;

    editingHomeworkId = id;
    document.getElementById('modalTitle').textContent = 'Edit Homework';

    document.getElementById('homeworkTitle').value = homework.title;
    document.getElementById('homeworkSubject').value = homework.subject;
    document.getElementById('homeworkDescription').value = homework.description || '';
    document.getElementById('assignedDate').value = homework.assigned_date;
    document.getElementById('dueDate').value = homework.due_date;
    document.getElementById('priority').value = homework.priority;
    document.getElementById('status').value = homework.status;

    document.getElementById('homeworkModal').classList.add('open');
}

function closeModal() {
    document.getElementById('homeworkModal').classList.remove('open');
    document.getElementById('homeworkForm').reset();
    editingHomeworkId = null;
}

// ---- Form Submission ---------------------------------------
function handleFormSubmit(e) {
    e.preventDefault();

    const formData = {
        title: document.getElementById('homeworkTitle').value.trim(),
        subject: document.getElementById('homeworkSubject').value,
        description: document.getElementById('homeworkDescription').value.trim(),
        assigned_date: document.getElementById('assignedDate').value,
        due_date: document.getElementById('dueDate').value,
        priority: document.getElementById('priority').value,
        status: document.getElementById('status').value
    };

    if (new Date(formData.due_date) < new Date(formData.assigned_date)) {
        showToast('Due date cannot be before assigned date', 'error');
        return;
    }

    let success;
    if (editingHomeworkId) {
        success = updateHomework(editingHomeworkId, formData);
    } else {
        success = addHomework(formData);
    }

    if (success) {
        closeModal();
    }
}

// ---- Theme Management --------------------------------------
function loadTheme() {
    const savedTheme = localStorage.getItem('theme') || 'light';
    if (savedTheme === 'dark') {
        document.body.classList.add('dark');
        document.querySelector('.theme-toggle span').textContent = 'Light Mode';
        document.querySelector('.theme-toggle i').className = 'fas fa-sun';
    }
}

function toggleTheme() {
    document.body.classList.toggle('dark');
    const isDark = document.body.classList.contains('dark');

    document.querySelector('.theme-toggle span').textContent = isDark ? 'Light Mode' : 'Dark Mode';
    document.querySelector('.theme-toggle i').className = isDark ? 'fas fa-sun' : 'fas fa-moon';

    localStorage.setItem('theme', isDark ? 'dark' : 'light');
}

// ---- UI Helper Functions -----------------------------------
function showToast(message, type = 'success') {
    const toast = document.getElementById('toast');
    const toastMessage = document.getElementById('toastMessage');
    const toastIcon = toast.querySelector('.toast-content i');

    toast.className = `toast ${type}`;
    toastMessage.textContent = message;

    const iconMap = {
        'success': 'fa-check-circle',
        'error': 'fa-exclamation-circle',
        'info': 'fa-info-circle'
    };

    toastIcon.className = `fas ${iconMap[type] || 'fa-info-circle'}`;

    toast.classList.add('show');

    setTimeout(() => {
        toast.classList.remove('show');
    }, 3500);
}

// ---- Event Listeners ---------------------------------------
function attachEventListeners() {
    // Navigation
    document.querySelectorAll('.nav-link').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();

            document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
            link.classList.add('active');

            currentView = link.dataset.view;

            const titleMap = {
                'dashboard': 'Dashboard',
                'all': 'All Homework',
                'today': "Today's Homework",
                'upcoming': 'Upcoming Homework',
                'pending': 'Pending Homework',
                'completed': 'Completed Homework',
                'overdue': 'Overdue Homework'
            };
            document.getElementById('pageTitle').textContent = titleMap[currentView];

            renderCurrentView();

            if (window.innerWidth <= 768) {
                document.getElementById('sidebar').classList.remove('open');
                const overlay = document.querySelector('.sidebar-overlay');
                if (overlay) overlay.classList.remove('open');
            }
        });
    });

    document.getElementById('addHomeworkBtn').addEventListener('click', openAddModal);
    document.getElementById('closeModal').addEventListener('click', closeModal);
    document.getElementById('cancelBtn').addEventListener('click', closeModal);
    document.getElementById('homeworkModal').addEventListener('click', (e) => {
        if (e.target.id === 'homeworkModal') closeModal();
    });
    document.getElementById('homeworkForm').addEventListener('submit', handleFormSubmit);
    document.getElementById('themeToggle').addEventListener('click', toggleTheme);

    document.getElementById('searchInput').addEventListener('input', (e) => {
        filters.search = e.target.value;
        if (currentView !== 'dashboard') renderCurrentView();
    });

    document.getElementById('subjectFilter').addEventListener('change', (e) => {
        filters.subject = e.target.value;
        if (currentView !== 'dashboard') renderCurrentView();
    });

    document.getElementById('statusFilter').addEventListener('change', (e) => {
        filters.status = e.target.value;
        if (currentView !== 'dashboard') renderCurrentView();
    });

    document.getElementById('sortBy').addEventListener('change', (e) => {
        filters.sortBy = e.target.value;
        if (currentView !== 'dashboard') renderCurrentView();
    });

    // Mobile menu
    document.getElementById('mobileMenuBtn').addEventListener('click', () => {
        const sidebar = document.getElementById('sidebar');
        sidebar.classList.add('open');

        let overlay = document.querySelector('.sidebar-overlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.className = 'sidebar-overlay';
            document.body.appendChild(overlay);

            overlay.addEventListener('click', () => {
                sidebar.classList.remove('open');
                overlay.classList.remove('open');
            });
        }
        overlay.classList.add('open');
    });

    document.getElementById('closeSidebar').addEventListener('click', () => {
        document.getElementById('sidebar').classList.remove('open');
        const overlay = document.querySelector('.sidebar-overlay');
        if (overlay) overlay.classList.remove('open');
    });
}
