'use strict';
'require view';
'require form';
'require uci';
'require ui';
'require fs';

const UPDATER_BIN = '/usr/libexec/solstice/update.sh';
const REPO_URL = 'https://github.com/Astruna/luci-theme-solstice';
const TRAFFIC_UPDATER_BIN = '/usr/libexec/solstice-traffic/update.sh';
const TRAFFIC_REPO_URL = 'https://github.com/Astruna/luci-app-solstice-traffic';

function parseExecJson(res) {
	const raw = (res && typeof res.stdout === 'string') ? res.stdout.trim() : '';
	if (!raw) return null;
	try {
		return JSON.parse(raw);
	} catch {
		const idx = raw.lastIndexOf('{');
		if (idx >= 0) {
			try { return JSON.parse(raw.slice(idx)); } catch {}
		}
		return null;
	}
}

return view.extend({
	load() {
		const uciP = uci.load('solstice').catch(() => {
			if (uci.state?.values) uci.state.values.solstice = {};
		});
		const execJson = (bin) =>
			(typeof fs !== 'undefined' && fs && typeof fs.exec === 'function')
				? fs.exec(bin, ['version']).then((res) => parseExecJson(res)).catch(() => null)
				: Promise.resolve(null);
		return Promise.all([uciP, execJson(UPDATER_BIN), execJson(TRAFFIC_UPDATER_BIN)])
			.then(([, verInfo, trafficVerInfo]) => ({ verInfo, trafficVerInfo }));
	},

	render(loaded) {
		const verInfo = loaded && loaded.verInfo ? loaded.verInfo : loaded;
		const trafficVerInfo = loaded && loaded.trafficVerInfo && loaded.trafficVerInfo.ok
			? loaded.trafficVerInfo
			: null;
		if (!uci.get('solstice', 'main')) {
			uci.add('solstice', 'solstice', 'main');
		}
		const zh = /^zh/i.test(document.documentElement.lang || navigator.language);
		const t = (cn, en) => (zh ? cn : en);

		const curCockpit = (uci.get('solstice', 'main', 'openclash_cockpit') ?? '1') !== '0';
		const curStyle = (uci.get('solstice', 'main', 'openclash_style') ?? '1') !== '0';
		this._ocState = { cockpit: curCockpit, style: curStyle };
		this._ocBoxes = {};

		const m = new form.Map(
			'solstice',
			t('Solstice 设置', 'Solstice Settings'),
			t(
				'管理 Solstice 主题的外观默认项、第三方插件无侵入适配与在线更新。点击「保存并应用」后立即生效。',
				'Configure Solstice appearance defaults, non-invasive plugin adaptations, and GitHub updates. Changes apply immediately after Save & Apply.'
			)
		);

		const s = m.section(form.NamedSection, 'main', 'solstice', t('外观与适配', 'Appearance & Adaptations'));
		s.anonymous = false;
		s.addremove = false;

		let o;

		// Single combined row: OpenClash Adaptation (Home Cockpit / Subpage Styling)
		o = s.option(form.DummyValue, '_openclash_adapt', t('OpenClash 适配', 'OpenClash Adaptation'));
		o.description = t(
			'均为无侵入实现（不修改 OpenClash 原文件），可分别独立开关首页驾驶舱与子页面样式适配。',
			'Fully non-invasive (zero changes to OpenClash files). Toggle the overview cockpit and subpage styling independently.'
		);
		o.renderWidget = () => {
			const mkToggle = (key, label, checked) => {
				const cb = E('input', {
					type: 'checkbox',
					checked: checked ? 'checked' : null,
					change: (ev) => {
						this._ocState[key] = !!ev.target.checked;
					}
				});
				this._ocBoxes[key] = cb;
				return E('label', { class: 'sol-inline-flag' }, [
					cb,
					E('span', {}, [label])
				]);
			};
			return E('div', { class: 'sol-inline-flags' }, [
				mkToggle('cockpit', t('首页', 'Home Cockpit'), this._ocState.cockpit),
				mkToggle('style', t('子页面', 'Subpages'), this._ocState.style)
			]);
		};

		o = s.option(
			form.Flag,
			'custom_select',
			t('自定义下拉菜单', 'Custom Dropdown Menus')
		);
		o.description = t(
			'将浏览器原生下拉菜单升级为跨系统一致的 Solstice 毛玻璃圆角菜单，消除不同操作系统下的割裂感。',
			'Upgrade native browser <select> popups to Solstice Air V frosted glass dropdown menus across all operating systems.'
		);
		o.default = '1';
		o.rmempty = false;

		this._optApp = s.option(
			form.ListValue,
			'appearance',
			t('默认外观模式', 'Default Appearance')
		);
		this._optApp.description = t(
			'设置主题默认外观；保存后将同步更新当前浏览器的外观模式。',
			'Default theme mode. Saving also updates the current browser appearance immediately.'
		);
		this._optApp.value('auto', t('跟随系统', 'Follow System'));
		this._optApp.value('day', t('浅色（澄白）', 'Light (Air)'));
		this._optApp.value('night', t('暗夜', 'Dark'));
		this._optApp.default = 'auto';
		this._optApp.rmempty = false;
		this._optApp.cfgvalue = (sid) => uci.get('solstice', sid, 'appearance') || 'auto';
		this._optApp.write = (sid, val) => uci.set('solstice', sid, 'appearance', val || 'auto');

		this._optPoll = s.option(
			form.ListValue,
			'poll_interval',
			t('首页采集间隔', 'Overview Poll Interval')
		);
		this._optPoll.description = t(
			'仅在打开系统总览页且标签页处于前台时采集，切到后台或其他页面自动暂停。',
			'Polls only while the Overview page is open in the foreground; pauses automatically in background tabs or subpages.'
		);
		this._optPoll.value('3', t('3 秒（高实时）', '3 seconds'));
		this._optPoll.value('5', t('5 秒（推荐）', '5 seconds (Recommended)'));
		this._optPoll.value('10', t('10 秒（省资源）', '10 seconds (Low CPU)'));
		this._optPoll.default = '5';
		this._optPoll.rmempty = false;
		this._optPoll.cfgvalue = (sid) => uci.get('solstice', sid, 'poll_interval') || '5';
		this._optPoll.write = (sid, val) => uci.set('solstice', sid, 'poll_interval', val || '5');

		// Section 2: Version & GitHub One-Click Update (mounted outside form.Map so Save/Reset never wipes upgrade state)
		const renderUpdaterRow = ({ title, desc, bin, defaultRepo, info }) => {
			const curVer = (info && info.current) ? info.current : '0.1.0';
			const pkgMgr = (info && info.pkg_mgr) ? info.pkg_mgr : 'opkg';
			const repoUrl = (info && info.repo_url) ? info.repo_url : defaultRepo;

			const state = { busy: false, reloading: false, check: null };

			const badgeEl = E('span', { class: 'sol-upd-badge is-idle' }, [
				t('未检查', 'Not checked')
			]);
			const msgEl = E('div', { class: 'sol-upd-msg' }, [
				t('点击「检查更新」获取 GitHub 最新版本。', 'Click "Check for Updates" to query GitHub Releases.')
			]);
			const notesWrap = E('div', { class: 'sol-upd-notes', style: 'display:none' });
			const logEl = E('pre', { class: 'sol-upd-log', style: 'display:none' });

			const checkBtn = E('button', {
				type: 'button',
				class: 'cbi-button cbi-button-neutral sol-upd-btn',
				click: () => runCheck()
			}, [t('检查更新', 'Check for Updates')]);

			const upgradeBtn = E('button', {
				type: 'button',
				class: 'cbi-button cbi-button-action important sol-upd-btn',
				style: 'display:none',
				click: () => runUpgrade()
			}, [t('立即更新', 'Update Now')]);

			const setBadge = (tone, text) => {
				badgeEl.className = 'sol-upd-badge is-' + tone;
				badgeEl.textContent = text;
			};

			const setBusy = (busy) => {
				state.busy = busy;
				checkBtn.disabled = busy;
				upgradeBtn.disabled = busy;
			};

			const showLog = (text) => {
				if (text) {
					logEl.textContent = text;
					logEl.style.display = '';
				} else {
					logEl.textContent = '';
					logEl.style.display = 'none';
				}
			};

			const renderCodeSpans = (text) => {
				const parts = [];
				const re = /`([^`\n]+)`/g;
				let last = 0;
				let m;
				while ((m = re.exec(text)) !== null) {
					if (m.index > last) parts.push(text.slice(last, m.index));
					parts.push(E('code', {}, [m[1]]));
					last = re.lastIndex;
				}
				if (last < text.length) parts.push(text.slice(last));
				return parts;
			};

			const renderInlineMd = (text) => {
				const out = [];
				const re = /`([^`\n]+)`|\*\*([^*\n]+)\*\*|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g;
				let last = 0;
				let m;
				while ((m = re.exec(text)) !== null) {
					if (m.index > last) out.push(text.slice(last, m.index));
					if (m[1] !== undefined) {
						out.push(E('code', {}, [m[1]]));
					} else if (m[2] !== undefined) {
						out.push(E('strong', {}, renderCodeSpans(m[2])));
					} else if (m[3] !== undefined && m[4] !== undefined) {
						out.push(E('a', {
							href: m[4],
							target: '_blank',
							rel: 'noopener noreferrer'
						}, [m[3]]));
					}
					last = re.lastIndex;
				}
				if (last < text.length) out.push(text.slice(last));
				return out;
			};

			const renderMarkdownNotes = (md) => {
				const lines = String(md || '').replace(/\r\n?/g, '\n').split('\n');
				const blocks = [];
				let listTag = '';
				let listItems = [];
				const flushList = () => {
					if (!listItems.length) return;
					blocks.push(E(listTag, { class: 'sol-upd-md-list' }, listItems));
					listItems = [];
					listTag = '';
				};
				for (const rawLine of lines) {
					const line = rawLine.trim();
					if (!line) {
						flushList();
						continue;
					}
					const hm = line.match(/^#{1,6}\s+(.+)$/);
					if (hm) {
						flushList();
						blocks.push(E('div', { class: 'sol-upd-md-h' }, renderInlineMd(hm[1])));
						continue;
					}
					const um = line.match(/^[-*]\s+(.+)$/);
					if (um) {
						if (listTag && listTag !== 'ul') flushList();
						listTag = 'ul';
						listItems.push(E('li', {}, renderInlineMd(um[1])));
						continue;
					}
					const om = line.match(/^\d+\.\s+(.+)$/);
					if (om) {
						if (listTag && listTag !== 'ol') flushList();
						listTag = 'ol';
						listItems.push(E('li', {}, renderInlineMd(om[1])));
						continue;
					}
					flushList();
					blocks.push(E('p', { class: 'sol-upd-md-p' }, renderInlineMd(line)));
				}
				flushList();
				return E('div', { class: 'sol-upd-notes-md' }, blocks);
			};

			const showNotes = (notes, releaseUrl) => {
				notesWrap.innerHTML = '';
				const safeRelUrl = releaseUrl && /^https?:\/\//i.test(releaseUrl) ? releaseUrl : '';
				if (!notes && !safeRelUrl) {
					notesWrap.style.display = 'none';
					return;
				}
				if (notes) {
					notesWrap.appendChild(renderMarkdownNotes(notes));
				}
				if (safeRelUrl) {
					notesWrap.appendChild(E('a', {
						class: 'sol-upd-link',
						href: safeRelUrl,
						target: '_blank',
						rel: 'noopener noreferrer'
					}, [t('在 GitHub 查看完整更新日志 ↗', 'View full release notes on GitHub ↗')]));
				}
				notesWrap.style.display = '';
			};

			const runCheck = () => {
				if (state.busy || state.reloading) return;
				if (typeof fs === 'undefined' || !fs || typeof fs.exec !== 'function') {
					setBadge('err', t('不可用', 'Unavailable'));
					msgEl.textContent = t('当前环境不支持 LuCI fs.exec 调用。', 'LuCI fs.exec is unavailable in this environment.');
					return;
				}
				setBusy(true);
				showLog('');
				showNotes('', '');
				upgradeBtn.style.display = 'none';
				setBadge('busy', t('检查中…', 'Checking…'));
				msgEl.textContent = t('正在从 GitHub 获取最新版本信息…', 'Fetching latest release metadata from GitHub…');

				return fs.exec(bin, ['check']).then((res) => {
					const data = parseExecJson(res);
					if (!data || !data.ok) {
						const errMsg = (data && data.error) || (res && res.stderr && res.stderr.trim()) ||
							t('无法连接 GitHub Releases。', 'Failed to reach GitHub Releases.');
						setBadge('err', t('检查失败', 'Check Failed'));
						msgEl.textContent = errMsg;
						if (data && data.log) showLog(data.log);
						return;
					}
					state.check = data;
					if (data.has_update) {
						setBadge('update', t('有新版本 v' + data.latest, 'Update v' + data.latest));
						msgEl.textContent = t(
							'当前 v' + data.current + ' → 最新 v' + data.latest + (data.asset_name ? '（' + data.asset_name + '）' : ''),
							'Current v' + data.current + ' → Latest v' + data.latest + (data.asset_name ? ' (' + data.asset_name + ')' : '')
						);
						showNotes(data.notes, data.release_url);
						upgradeBtn.textContent = t('立即更新至 v' + data.latest, 'Update to v' + data.latest);
						upgradeBtn.style.display = '';
					} else {
						setBadge('ok', t('已是最新', 'Up to Date'));
						msgEl.textContent = t(
							'当前版本 v' + data.current + ' 已是 GitHub 最新版本。',
							'Current version v' + data.current + ' is already the latest release.'
						);
					}
				}).catch((err) => {
					setBadge('err', t('检查失败', 'Check Failed'));
					msgEl.textContent = String(err && err.message ? err.message : err);
				}).finally(() => {
					if (!state.reloading) setBusy(false);
				});
			};

			const runUpgrade = () => {
				if (state.busy || state.reloading) return;
				if (typeof fs === 'undefined' || !fs || typeof fs.exec !== 'function') return;
				setBusy(true);
				showLog('');
				setBadge('busy', t('更新中…', 'Updating…'));
				msgEl.textContent = t(
					'正在从 GitHub 下载、校验 SHA256 并安装新版本，请勿关闭页面…',
					'Downloading from GitHub, verifying SHA256, and installing. Please keep this page open…'
				);

				return fs.exec(bin, ['upgrade']).then((res) => {
					const data = parseExecJson(res);
					if (!data || !data.ok) {
						const errMsg = (data && data.error) || (res && res.stderr && res.stderr.trim()) ||
							t('更新失败，请查看日志。', 'Upgrade failed. See log below.');
						setBadge('err', t('更新失败', 'Update Failed'));
						msgEl.textContent = errMsg;
						if (data && data.log) showLog(data.log);
						return;
					}
					state.reloading = true;
					setBadge('ok', t('更新成功', 'Updated'));
					msgEl.textContent = t(
						'已从 v' + data.from + ' 更新至 v' + data.to + '，正在自动刷新页面…',
						'Updated from v' + data.from + ' to v' + data.to + '. Reloading page…'
					);
					upgradeBtn.style.display = 'none';
					setTimeout(() => {
						if (typeof window !== 'undefined' && window.location && typeof window.location.reload === 'function') {
							window.location.reload();
						}
					}, 1500);
				}).catch((err) => {
					setBadge('err', t('更新失败', 'Update Failed'));
					msgEl.textContent = String(err && err.message ? err.message : err);
				}).finally(() => {
					if (!state.reloading) setBusy(false);
				});
			};

			return E('div', { class: 'cbi-value' }, [
				E('label', { class: 'cbi-value-title' }, [title]),
				E('div', { class: 'cbi-value-field' }, [
					E('div', { class: 'sol-upd-card' }, [
						E('div', { class: 'sol-upd-head' }, [
							E('div', { class: 'sol-upd-meta' }, [
								E('span', { class: 'sol-upd-ver' }, ['v' + curVer]),
								E('span', { class: 'sol-upd-mgr' }, [pkgMgr]),
								badgeEl,
								E('a', {
									class: 'sol-upd-link',
									href: repoUrl,
									target: '_blank',
									rel: 'noopener noreferrer'
								}, ['GitHub ↗'])
							]),
							E('div', { class: 'sol-upd-actions' }, [checkBtn, upgradeBtn])
						]),
						msgEl,
						notesWrap,
						logEl
					]),
					E('div', { class: 'cbi-value-description' }, [desc])
				])
			]);
		};

		const renderUpdaterSection = () => {
			const rows = [
				renderUpdaterRow({
					title: t('Solstice 主题', 'Solstice Theme'),
					desc: t(
						'直接从 GitHub Releases 检查最新版本并校验 SHA256 后升级；当前主题设置会被自动保留。',
						'Check GitHub Releases directly and upgrade with SHA256 verification. Your Solstice settings are preserved automatically.'
					),
					bin: UPDATER_BIN,
					defaultRepo: REPO_URL,
					info: verInfo
				})
			];
			if (trafficVerInfo) {
				rows.push(renderUpdaterRow({
					title: t('Solstice 流量统计', 'Solstice Traffic'),
					desc: t(
						'检测到已安装配套流量统计插件，可在此一键更新（也可在流量统计页顶部版本胶囊中更新）；历史流量数据会自动保留。',
						'Companion traffic plugin detected. Upgrade here or via the version pill on the Traffic Statistics page; historical data is preserved automatically.'
					),
					bin: TRAFFIC_UPDATER_BIN,
					defaultRepo: TRAFFIC_REPO_URL,
					info: trafficVerInfo
				}));
			}
			return E('div', { class: 'cbi-section' }, [
				E('h3', {}, [t('版本与更新', 'Version & Updates')]),
				E('div', { class: 'cbi-section-node' }, rows)
			]);
		};

		this._map = m;
		const updaterEl = renderUpdaterSection();
		return m.render().catch(() => {
			if (uci.state?.values) uci.state.values.solstice = uci.state.values.solstice || {};
			if (!uci.get('solstice', 'main')) uci.add('solstice', 'solstice', 'main');
			return m.renderContents();
		}).then((mapEl) => E('div', { class: 'sol-settings-wrap' }, [mapEl, updaterEl]));
	},

	handleReset() {
		const curCockpit = (uci.get('solstice', 'main', 'openclash_cockpit') ?? '1') !== '0';
		const curStyle = (uci.get('solstice', 'main', 'openclash_style') ?? '1') !== '0';
		this._ocState = { cockpit: curCockpit, style: curStyle };
		if (this._ocBoxes?.cockpit) this._ocBoxes.cockpit.checked = curCockpit;
		if (this._ocBoxes?.style) this._ocBoxes.style.checked = curStyle;
		return this._map.reset();
	},

	handleSave() {
		return this._map.save(() => {
			if (!uci.get('solstice', 'main')) {
				uci.add('solstice', 'solstice', 'main');
			}
			uci.set('solstice', 'main', 'openclash_cockpit', this._ocState.cockpit ? '1' : '0');
			uci.set('solstice', 'main', 'openclash_style', this._ocState.style ? '1' : '0');
		});
	},

	handleSaveApply(ev, mode) {
		return this.handleSave(ev).then(() => {
			const appMode = uci.get('solstice', 'main', 'appearance') || 'auto';
			try {
				if (typeof window.solsticeSetMode === 'function') {
					window.solsticeSetMode(appMode);
				} else {
					localStorage.setItem('solstice:appearance', appMode);
				}
				sessionStorage.removeItem('solstice:oc_native');
			} catch {}
			return ui.changes.apply(mode == '0');
		});
	}
});
