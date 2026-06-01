(function () {
	const SECTION_META = [
		{ key: 'added', label: 'Добавлено', cls: 'tag-added' },
		{ key: 'changed', label: 'Изменено', cls: 'tag-changed' },
		{ key: 'dropped', label: 'Отказались', cls: 'tag-dropped' }
	];

	function fetchJson(url) {
		return fetch(url).then(function (res) {
			if (!res.ok) throw new Error('HTTP ' + res.status + ': ' + url);
			return res.json();
		});
	}

	function escapeHtml(str) {
		return String(str)
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;');
	}

	function initIndex() {
		const listEl = document.getElementById('posts-list');
		const filtersEl = document.getElementById('repo-filters');
		if (!listEl || !filtersEl) return;

		let allPosts = [];
		let activeRepo = 'Все';

		function renderFilters(posts) {
			const repos = ['Все'];
			posts.forEach(function (post) {
				(post.repos || [post.repo]).forEach(function (repo) {
					if (repo && repos.indexOf(repo) === -1) repos.push(repo);
				});
			});

			filtersEl.innerHTML = repos.map(function (repo, idx) {
				const cls = repo === activeRepo ? 'filter-btn active' : 'filter-btn';
				const btn = '<button class="' + cls + '" data-repo="' + escapeHtml(repo) + '">' + escapeHtml(repo) + '</button>';
				if (idx === 0) {
					return btn + '<span class="filter-break"></span>';
				}
				if (idx < repos.length - 1) {
					return btn + '<span class="filter-arrow">→</span>';
				}
				return btn;
			}).join('');

			filtersEl.querySelectorAll('.filter-btn').forEach(function (btn) {
				btn.addEventListener('click', function () {
					activeRepo = this.getAttribute('data-repo');
					renderFilters(allPosts);
					renderPosts();
				});
			});
		}

		function renderPosts() {
			const filtered = allPosts.filter(function (post) {
				if (activeRepo === 'Все') return true;
				const repos = post.repos || [post.repo];
				return repos.indexOf(activeRepo) !== -1;
			});

			listEl.innerHTML = filtered.slice().reverse().map(function (post) {
				return (
					'<a class="post-card" href="post.html?id=' + encodeURIComponent(post.id) + '">' +
						'<div class="post-card-top">' +
							'<span class="badge-date">' + escapeHtml(post.date) + '</span>' +
							'<span class="badge-repo">' + escapeHtml(post.repo) + '</span>' +
							(post.commit ? '<span class="badge-commit">' + escapeHtml(post.commit) + '</span>' : '') +
						'</div>' +
						'<h2 class="post-card-title">' + escapeHtml(post.title) + '</h2>' +
						'<p class="post-card-summary">' + escapeHtml(post.summary) + '</p>' +
					'</a>'
				);
			}).join('');
		}

		fetchJson('posts/index.json')
			.then(function (posts) {
				allPosts = posts;
				renderFilters(allPosts);
				renderPosts();
			})
			.catch(function (err) {
				listEl.innerHTML =
					'<div class="status-msg">Не удалось загрузить <code>posts/index.json</code>. ' +
					'Если страница открыта через <code>file://</code>, запустите локальный сервер (<code>python3 -m http.server</code>) или откройте через GitHub Pages.</div>';
				console.error(err);
			});
	}

	function initPost() {
		const bodyEl = document.getElementById('post-body');
		if (!bodyEl) return;

		const params = new URLSearchParams(window.location.search);
		const postId = params.get('id');

		const titleEl = document.getElementById('post-title');
		const leadEl = document.getElementById('post-lead');
		const metaEl = document.getElementById('post-meta');
		const subbarMetaEl = document.getElementById('subbar-meta');
		const demoBtn = document.getElementById('demo-btn');
		const navEl = document.getElementById('post-nav');
		const notesList = document.getElementById('notes-list');
		const filesCard = document.getElementById('files-card');
		const filesList = document.getElementById('files-list');

		if (!postId) {
			titleEl.textContent = 'Выпуск не выбран';
			subbarMetaEl.textContent = 'Нет параметра ?id=';
			return;
		}

		Promise.all([
			fetchJson('posts/index.json'),
			fetchJson('posts/' + encodeURIComponent(postId) + '.json')
		])
			.then(function (results) {
				const allPosts = results[0];
				const data = results[1];

				document.title = data.title + ' — Yokhane Devlog';
				titleEl.textContent = data.title;
				leadEl.innerHTML = data.lead || '';
				subbarMetaEl.textContent = data.date + ' · ' + data.repo;

				metaEl.innerHTML =
					'<span class="badge-date">' + escapeHtml(data.date) + '</span>' +
					'<span class="badge-repo">' + escapeHtml(data.repo) + '</span>' +
					(data.commit ? '<span class="badge-commit">' + escapeHtml(data.commit) + '</span>' : '');

				if (data.demoUrl) {
					demoBtn.href = data.demoUrl;
					demoBtn.style.display = 'inline-block';
				}

				bodyEl.innerHTML = SECTION_META.map(function (sec) {
					const items = data[sec.key];
					if (!items || items.length === 0) return '';
					return (
						'<section class="changelog-section">' +
							'<div class="section-tag ' + sec.cls + '">' + sec.label + '</div>' +
							'<ul class="changelog-list">' +
								items.map(function (item) { return '<li>' + item + '</li>'; }).join('') +
							'</ul>' +
						'</section>'
					);
				}).join('');

				renderNotes(data.notes, notesList);
				if (data.files && data.files.length > 0) {
					filesCard.style.display = 'block';
					filesList.innerHTML = data.files.map(function (f) {
						return '<li><code>' + escapeHtml(f) + '</code></li>';
					}).join('');
				}

				renderPrevNext(allPosts, postId, navEl);
			})
			.catch(function (err) {
				titleEl.textContent = 'Ошибка загрузки записи';
				bodyEl.innerHTML = '<div class="status-msg">Не удалось загрузить данные поста <code>' + escapeHtml(postId) + '</code>.</div>';
				console.error(err);
			});
	}

	function renderNotes(notes, container) {
		if (!container || !notes) return;
		const list = Array.isArray(notes) ? notes : Object.keys(notes).map(function (k) { return notes[k]; });
		if (list.length === 0) {
			container.style.display = 'none';
			return;
		}
		container.innerHTML = list.map(function (note) {
			return (
				'<div class="note-card">' +
					'<div class="card-header">' + escapeHtml(note.title || 'Заметка') + '</div>' +
					'<div class="card-body">' + (note.text || '') + '</div>' +
				'</div>'
			);
		}).join('');
	}

	function renderPrevNext(allPosts, currentId, navEl) {
		const idx = allPosts.findIndex(function (p) { return p.id === currentId; });
		if (idx === -1) return;
		const prev = idx > 0 ? allPosts[idx - 1] : null;
		const next = idx < allPosts.length - 1 ? allPosts[idx + 1] : null;

		function renderNavSlot(post, cls, dirLabel) {
			if (!post) return '<div class="nav-spacer"></div>';
			return '<a class="nav-link ' + cls + '" href="post.html?id=' + encodeURIComponent(post.id) + '">' +
				'<span class="nav-dir">' + dirLabel + '</span>' +
				escapeHtml(post.date + ' · ' + post.title) +
			'</a>';
		}

		navEl.innerHTML =
			renderNavSlot(prev, 'prev', '← Предыдущий этап') +
			renderNavSlot(next, 'next', 'Следующий этап →');
	}

	initIndex();
	initPost();
})();
