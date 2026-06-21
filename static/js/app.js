document.addEventListener('DOMContentLoaded', () => {
    // State management
    let releaseNotes = [];
    let currentFilter = 'all';
    let searchQuery = '';
    let selectedNote = null;

    // Cache DOM Elements
    const grid = document.getElementById('notes-grid');
    const emptyState = document.getElementById('empty-state');
    const searchInput = document.getElementById('search-input');
    const clearSearchBtn = document.getElementById('clear-search');
    const filterChips = document.getElementById('filter-chips');
    const btnRefresh = document.getElementById('btn-refresh');
    const refreshIcon = btnRefresh.querySelector('.icon-refresh');
    const syncTimeText = document.getElementById('sync-time');
    
    // Modal Elements
    const tweetModal = document.getElementById('tweet-modal');
    const btnCloseModal = document.getElementById('btn-close-modal');
    const tweetTextarea = document.getElementById('tweet-textarea');
    const previewBadge = document.getElementById('preview-badge');
    const previewDate = document.getElementById('preview-date');
    const btnAutoShorten = document.getElementById('btn-auto-shorten');
    const btnCopyTweet = document.getElementById('btn-copy-tweet');
    const btnPostTweet = document.getElementById('btn-post-tweet');
    const charCountText = document.getElementById('char-count');
    const progressCircle = document.querySelector('.progress-ring__circle');
    const lengthWarning = document.getElementById('length-warning');
    
    // Toast Element
    const toast = document.getElementById('toast');
    const toastMessage = document.getElementById('toast-message');

    // Constants
    const TWITTER_CHAR_LIMIT = 280;
    const RING_CIRCUMFERENCE = 2 * Math.PI * 12; // 75.39

    // Initialize application
    fetchNotes();

    // Event Listeners
    btnRefresh.addEventListener('click', () => fetchNotes(true));
    
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase().trim();
        clearSearchBtn.style.display = searchQuery ? 'flex' : 'none';
        renderFilteredNotes();
    });

    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        clearSearchBtn.style.display = 'none';
        renderFilteredNotes();
        searchInput.focus();
    });

    // Close modal triggers
    btnCloseModal.addEventListener('click', closeTweetModal);
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) closeTweetModal();
    });

    // Textarea character counting
    tweetTextarea.addEventListener('input', updateCharCount);

    // Modal Actions
    btnAutoShorten.addEventListener('click', autoShortenTweet);
    btnCopyTweet.addEventListener('click', copyTweetText);
    btnPostTweet.addEventListener('click', postTweet);

    // Fetch notes from Flask API
    async function fetchNotes(force = false) {
        setLoadingState(true);
        try {
            const url = `/api/release-notes${force ? '?force=true' : ''}`;
            const response = await fetch(url);
            const data = await response.json();
            
            if (data.success) {
                releaseNotes = data.notes;
                updateSyncTime();
                renderFilters();
                renderFilteredNotes();
            } else {
                showToast(`Error: ${data.error || 'Failed to fetch release notes'}`, 'error');
                showErrorState();
            }
        } catch (error) {
            console.error('Fetch error:', error);
            showToast('Network error, please try again.', 'error');
            showErrorState();
        } finally {
            setLoadingState(false);
        }
    }

    // Set loading / skeleton states
    function setLoadingState(isLoading) {
        if (isLoading) {
            btnRefresh.disabled = true;
            refreshIcon.classList.add('spinning');
            
            // Show loading skeletons
            grid.innerHTML = `
                <div class="skeleton-card glass-panel">
                    <div class="sk-header"><div class="sk-badge"></div><div class="sk-date"></div></div>
                    <div class="sk-body"><div class="sk-line"></div><div class="sk-line"></div><div class="sk-line short"></div></div>
                </div>
                <div class="skeleton-card glass-panel">
                    <div class="sk-header"><div class="sk-badge"></div><div class="sk-date"></div></div>
                    <div class="sk-body"><div class="sk-line"></div><div class="sk-line"></div><div class="sk-line short"></div></div>
                </div>
                <div class="skeleton-card glass-panel">
                    <div class="sk-header"><div class="sk-badge"></div><div class="sk-date"></div></div>
                    <div class="sk-body"><div class="sk-line"></div><div class="sk-line"></div><div class="sk-line short"></div></div>
                </div>
            `;
            emptyState.style.display = 'none';
        } else {
            btnRefresh.disabled = false;
            refreshIcon.classList.remove('spinning');
        }
    }

    // Show error message in grid
    function showErrorState() {
        grid.innerHTML = '';
        emptyState.querySelector('h2').textContent = 'Loading Failed';
        emptyState.querySelector('p').textContent = 'Could not fetch release notes. Check your internet connection or try again.';
        emptyState.style.display = 'flex';
    }

    // Update timestamp
    function updateSyncTime() {
        const now = new Date();
        const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        syncTimeText.textContent = `Synced at ${timeStr}`;
    }

    // Dynamic Filter Chips renderer based on data
    function renderFilters() {
        // Count frequencies of each category
        const counts = { all: releaseNotes.length };
        
        releaseNotes.forEach(note => {
            const cat = note.category.toLowerCase();
            counts[cat] = (counts[cat] || 0) + 1;
        });

        // Clear existing dynamic chips (keep 'All')
        filterChips.innerHTML = `
            <button class="chip ${currentFilter === 'all' ? 'active' : ''}" data-category="all" id="chip-all">
                All <span class="count-badge">${counts.all}</span>
            </button>
        `;

        // Sort categories to display in order (e.g. Feature, Issue, Announcement, Deprecated, General)
        const order = ['feature', 'issue', 'announcement', 'deprecated', 'fix', 'change'];
        const uniqueCategories = [...new Set(releaseNotes.map(n => n.category.toLowerCase()))];
        
        // Sort remaining categories alphabetically
        uniqueCategories.sort((a, b) => {
            const indexA = order.indexOf(a);
            const indexB = order.indexOf(b);
            if (indexA !== -1 && indexB !== -1) return indexA - indexB;
            if (indexA !== -1) return -1;
            if (indexB !== -1) return 1;
            return a.localeCompare(b);
        });

        uniqueCategories.forEach(cat => {
            if (counts[cat] === 0) return;
            const originalName = releaseNotes.find(n => n.category.toLowerCase() === cat).category;
            
            const chip = document.createElement('button');
            chip.className = `chip ${currentFilter === cat ? 'active' : ''}`;
            chip.dataset.category = cat;
            chip.innerHTML = `${originalName} <span class="count-badge">${counts[cat]}</span>`;
            
            filterChips.appendChild(chip);
        });

        // Add event listeners to newly generated chips
        filterChips.querySelectorAll('.chip').forEach(chip => {
            chip.addEventListener('click', () => {
                filterChips.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
                chip.classList.add('active');
                currentFilter = chip.dataset.category;
                renderFilteredNotes();
            });
        });
    }

    // Filter notes based on chip selection & search query
    function renderFilteredNotes() {
        let filtered = releaseNotes;

        // Apply category filter
        if (currentFilter !== 'all') {
            filtered = filtered.filter(note => note.category.toLowerCase() === currentFilter);
        }

        // Apply search query filter
        if (searchQuery) {
            filtered = filtered.filter(note => {
                return note.date.toLowerCase().includes(searchQuery) ||
                       note.category.toLowerCase().includes(searchQuery) ||
                       note.text.toLowerCase().includes(searchQuery) ||
                       note.content.toLowerCase().includes(searchQuery);
            });
        }

        renderNotesGrid(filtered);
    }

    // Render cards to UI
    function renderNotesGrid(notes) {
        grid.innerHTML = '';
        
        if (notes.length === 0) {
            emptyState.style.display = 'flex';
            emptyState.querySelector('h2').textContent = 'No Updates Found';
            emptyState.querySelector('p').textContent = 'Try adjusting your search terms or filters.';
            return;
        }

        emptyState.style.display = 'none';

        notes.forEach((note, index) => {
            const card = document.createElement('article');
            card.className = 'note-card glass-panel';
            
            // Set dynamic CSS properties based on category
            const styles = getCategoryStyles(note.category);
            card.style.setProperty('--category-color', styles.color);
            card.style.setProperty('--category-bg', styles.bg);
            card.style.setProperty('--category-border', styles.border);
            
            // Inline SVG Category Icons
            let catIcon = 'info';
            if (note.category.toLowerCase().includes('feature')) catIcon = 'sparkles';
            else if (note.category.toLowerCase().includes('issue')) catIcon = 'alert-triangle';
            else if (note.category.toLowerCase().includes('announcement')) catIcon = 'megaphone';
            else if (note.category.toLowerCase().includes('deprecat')) catIcon = 'slash';
            else if (note.category.toLowerCase().includes('fix')) catIcon = 'wrench';

            card.innerHTML = `
                <div class="card-header">
                    <span class="category-badge">
                        <i data-lucide="${catIcon}" style="width:12px;height:12px;"></i>
                        ${note.category}
                    </span>
                    <span class="card-date">
                        <i data-lucide="calendar" style="width:12px;height:12px;"></i>
                        ${note.date}
                    </span>
                </div>
                <div class="card-body">
                    ${note.content}
                </div>
                <div class="card-footer">
                    <a href="${note.link}" target="_blank" rel="noopener noreferrer" class="btn-card-action">
                        <i data-lucide="external-link" style="width:14px;height:14px;"></i>
                        Source
                    </a>
                    <button class="btn-card-action btn-tweet-now" data-index="${index}">
                        <i data-lucide="twitter" style="width:14px;height:14px;"></i>
                        Tweet
                    </button>
                </div>
            `;

            // Setup direct click event for Tweeting
            card.querySelector('.btn-tweet-now').addEventListener('click', () => {
                openTweetModal(note);
            });

            grid.appendChild(card);
        });

        // Initialize newly rendered icons
        lucide.createIcons();
    }

    // Helper: Map categories to theme colors
    function getCategoryStyles(category) {
        const cat = category.toLowerCase();
        if (cat.includes('feature')) {
            return { color: 'var(--color-feature)', bg: 'var(--color-feature-bg)', border: 'var(--color-feature-border)' };
        } else if (cat.includes('issue')) {
            return { color: 'var(--color-issue)', bg: 'var(--color-issue-bg)', border: 'var(--color-issue-border)' };
        } else if (cat.includes('announc')) {
            return { color: 'var(--color-announcement)', bg: 'var(--color-announcement-bg)', border: 'var(--color-announcement-border)' };
        } else if (cat.includes('deprecat')) {
            return { color: 'var(--color-deprecated)', bg: 'var(--color-deprecated-bg)', border: 'var(--color-deprecated-border)' };
        } else {
            return { color: 'var(--color-general)', bg: 'var(--color-general-bg)', border: 'var(--color-general-border)' };
        }
    }

    // Open Tweet Composer Modal
    function openTweetModal(note) {
        selectedNote = note;
        
        // Dynamic badge style inside modal
        const styles = getCategoryStyles(note.category);
        previewBadge.textContent = note.category;
        previewBadge.style.color = styles.color;
        previewBadge.style.backgroundColor = styles.bg;
        previewBadge.style.borderColor = styles.border;
        
        previewDate.textContent = note.date;

        // Auto-generate tweet content
        const tweetText = generateTweetText(note);
        tweetTextarea.value = tweetText;
        
        // Show Modal
        tweetModal.style.display = 'flex';
        updateCharCount();
        tweetTextarea.focus();
    }

    function closeTweetModal() {
        tweetModal.style.display = 'none';
        selectedNote = null;
    }

    // Construct high-impact tweet text
    function generateTweetText(note) {
        const intro = `📢 BigQuery ${note.category} (${note.date}):\n\n`;
        const body = note.text;
        const outro = `\n\nRead more: ${note.link}\n#BigQuery #GoogleCloud`;
        return `${intro}${body}${outro}`;
    }

    // Dynamic Character Counter & Progress Bar update
    function updateCharCount() {
        const text = tweetTextarea.value;
        const len = text.length;
        const remaining = TWITTER_CHAR_LIMIT - len;
        
        charCountText.textContent = remaining;
        
        // Progress Ring offset
        const percentage = Math.min(len / TWITTER_CHAR_LIMIT, 1);
        const offset = RING_CIRCUMFERENCE - (percentage * RING_CIRCUMFERENCE);
        progressCircle.style.strokeDashoffset = offset;

        // Color transitions depending on character limit
        if (remaining < 0) {
            progressCircle.style.stroke = '#f43f5e'; // Red
            charCountText.style.color = '#f43f5e';
            lengthWarning.style.display = 'flex';
        } else if (remaining <= 20) {
            progressCircle.style.stroke = '#f59e0b'; // Amber Warning
            charCountText.style.color = '#f59e0b';
            lengthWarning.style.display = 'none';
        } else {
            progressCircle.style.stroke = '#1d9bf0'; // Default Twitter Blue
            charCountText.style.color = 'var(--text-secondary)';
            lengthWarning.style.display = 'none';
        }
    }

    // Smart Text Shortening to fit 280 limit
    function autoShortenTweet() {
        if (!selectedNote) return;
        
        const intro = `📢 BigQuery ${selectedNote.category} (${selectedNote.date}):\n\n`;
        const outro = `\n\nRead more: ${selectedNote.link}\n#BigQuery #GoogleCloud`;
        
        // Calculate max allowed length for body content
        const fixedLength = intro.length + outro.length;
        const maxBodyLen = TWITTER_CHAR_LIMIT - fixedLength - 3; // -3 for "..."
        
        if (maxBodyLen <= 0) {
            showToast('Note metadata is too long to auto-shorten!', 'error');
            return;
        }

        let bodyText = selectedNote.text;
        
        if (bodyText.length > maxBodyLen) {
            bodyText = bodyText.substring(0, maxBodyLen).trim() + '...';
        }

        tweetTextarea.value = `${intro}${bodyText}${outro}`;
        updateCharCount();
        showToast('Tweet shortened to fit limit! ✨');
    }

    // Clipboard copier
    function copyTweetText() {
        const text = tweetTextarea.value;
        navigator.clipboard.writeText(text).then(() => {
            showToast('Copied to clipboard!');
        }).catch(err => {
            console.error('Clipboard copy failed:', err);
            showToast('Failed to copy text', 'error');
        });
    }

    // Post to Twitter Intent API
    function postTweet() {
        const text = tweetTextarea.value;
        const intentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
        window.open(intentUrl, '_blank', 'noopener,noreferrer');
    }

    // Custom Toast notification display
    function showToast(message, type = 'success') {
        toastMessage.textContent = message;
        
        // Set icon depending on success / error
        const toastIcon = toast.querySelector('.toast-icon');
        if (type === 'error') {
            toast.style.background = 'rgba(244, 63, 94, 0.9)';
            toast.style.boxShadow = '0 4px 20px rgba(244, 63, 94, 0.3)';
            toastIcon.setAttribute('data-lucide', 'alert-circle');
        } else {
            toast.style.background = 'rgba(16, 185, 129, 0.9)';
            toast.style.boxShadow = '0 4px 20px rgba(16, 185, 129, 0.3)';
            toastIcon.setAttribute('data-lucide', 'check-circle');
        }
        
        lucide.createIcons();
        toast.style.display = 'flex';
        
        // Clear previous timeouts if click is spammed
        if (window.toastTimeout) clearTimeout(window.toastTimeout);
        
        window.toastTimeout = setTimeout(() => {
            toast.style.display = 'none';
        }, 3000);
    }
});
