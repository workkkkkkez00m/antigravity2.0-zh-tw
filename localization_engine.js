const fs = require('fs');
const path = require('path');
const child_process = require('child_process');
const readline = require('readline');
const crypto = require('crypto');

const PROJECT_ID = 'antigravity2-zh-hant-tw';
const PROJECT_NAME = 'Antigravity 2.0 繁體中文套件';
const ENGINE_VERSION = '1.0.20';
const SIGNATURE = 'ZH-HANT-TW';

const SIGNATURE_START = '/* --- ANTIGRAVITY ZH-HANT-TW LOCALIZATION START --- */';
const SIGNATURE_END = '/* --- ANTIGRAVITY ZH-HANT-TW LOCALIZATION END --- */';

function resolveAsarCli() {
    const localAsarPath = path.join(__dirname, 'node_modules', '@electron', 'asar', 'bin', 'asar.mjs');
    if (fs.existsSync(localAsarPath)) {
        return localAsarPath;
    }
    return null;
}

function runAsarCommand(action, args) {
    const asarCli = resolveAsarCli();
    if (!asarCli) {
        console.error('[錯誤] 找不到本地 @electron/asar CLI。');
        console.error('  請先在專案目錄執行 npm install，再重新執行安裝。');
        return { success: false, stdout: '', stderr: '本地 @electron/asar 未安裝' };
    }

    const nodeExe = process.execPath;
    const cmd = `"${nodeExe}" "${asarCli}" ${action} ${args.map(a => `"${a}"`).join(' ')}`;
    return runCommandSync(cmd);
}

function checkEnvironment() {
    const asarCli = resolveAsarCli();
    if (!asarCli) {
        console.error('');
        console.error('╔══════════════════════════════════════════════════════════╗');
        console.error('║  [環境檢查] 找不到本地 @electron/asar CLI                ║');
        console.error('║                                                          ║');
        console.error('║  請先在專案根目錄執行：                                  ║');
        console.error('║    npm install                                            ║');
        console.error('║                                                          ║');
        console.error('║  完成後再重新執行安裝腳本。                              ║');
        console.error('╚══════════════════════════════════════════════════════════╝');
        console.error('');
        return false;
    }
    console.log(`[環境檢查] 本地 asar CLI 已就緒：${asarCli}`);
    return true;
}

function normalizeText(text) {
    if (!text) return '';
    return text
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201C\u201D]/g, '"');
}

function loadDictionary() {
    const totalMap = {};
    const dictsDir = path.join(__dirname, 'dicts');

    if (!fs.existsSync(dictsDir)) {
        console.warn(`[警告] 找不到字典目錄：${dictsDir}`);
        return totalMap;
    }

    const files = fs.readdirSync(dictsDir).filter(file => file.endsWith('.json')).sort();

    for (const file of files) {
        try {
            const filePath = path.join(dictsDir, file);
            const fileContent = fs.readFileSync(filePath, 'utf-8');
            const data = JSON.parse(fileContent);

            for (const [k, v] of Object.entries(data)) {
                const normK = normalizeText(k);
                if (normK) totalMap[normK] = v;
            }
        } catch (e) {
            console.warn(`[警告] 無法讀取字典檔：${file}`);
            console.warn(e.message);
        }
    }

    return totalMap;
}

function generateJs() {
    const fullDict = loadDictionary();
    const longEntries = Object.entries(fullDict).sort((a, b) => b[0].length - a[0].length);

    const dictJson = JSON.stringify(fullDict, null, 4);
    const entriesJson = JSON.stringify(longEntries);

    const jsSource = `${SIGNATURE_START}
(() => {
    if (window.__ANTIGRAVITY_ZH_TW_LOADED__) return;
    window.__ANTIGRAVITY_ZH_TW_LOADED__ = true;

    const injectStyle = () => {
        if (!document.getElementById('ag-zh-hant-tooltip-style')) {
            const style = document.createElement('style');
            style.id = 'ag-zh-hant-tooltip-style';
            style.textContent = \`
                .react-tooltip-content-wrapper:not([data-ag-tooltip-ready="true"]),
                [class*="react-tooltip" i]:not([data-ag-tooltip-ready="true"]) {
                    visibility: hidden !important;
                    opacity: 0 !important;
                }
            \`;
            const parent = document.head || document.documentElement;
            if (parent) parent.appendChild(style);
        }
    };
    injectStyle();

    const map = new Map(Object.entries(DICT_PLACEHOLDER));
    const lowerMap = new Map();
    for (const [k, v] of map.entries()) lowerMap.set(k.toLowerCase(), v);
    const conversationControlLabels = {
        'Response actions': '回應操作',
        'Table options': '表格選項'
    };

    const longEntries = REPLACEMENT_ENTRIES_PLACEHOLDER;
    const done = new WeakSet();

    const tooltipPortalSelectors = [
        '.react-tooltip-content-wrapper', '[class*="react-tooltip" i]',
        '[role="tooltip"]', '[data-radix-popper-content-wrapper]',
        '[data-radix-tooltip-content]', '[data-slot="tooltip-content"]',
        '[data-side][data-align]', '.tooltip', '.Tooltip',
        '.tooltip-content', '.tooltipContent', '.popover',
        '.popover-content', '.PopoverContent'
    ];

    const BLOCKED_CLASSES = ['monaco-editor', 'editor-container', 'terminal', 'output-view', 'debug-console', 'code-view', 'artifact-container', 'suggest-widget'];
    const BLOCKED_TAGS = ['SCRIPT', 'STYLE', 'CODE', 'PRE', 'INPUT', 'TEXTAREA', 'SVG', 'CANVAS', 'SYMBOL', 'PATH'];

    function norm(s) {
        if (!s) return '';
        return s.replace(/\\s+/g, ' ').replace(/[\\u2018\\u2019]/g, "'").replace(/[\\u201C\\u201D]/g, '"').trim();
    }

    function translateCancelShortcut(value) {
        const match = value.match(/^(\\s*)Cancel(\\s*\\([^()]+\\))(\\s*)$/i);
        return match ? match[1] + (map.get('Cancel') || '取消') + match[2] + match[3] : null;
    }

    const greetingRules = [
        [/^Hi (.+), what can we get done today\\?$/, name => '嗨，' + name + '，今天想完成什麼？'],
        [/^Hey (.+), what should we build today\\?$/, name => '嗨，' + name + '，今天想打造什麼？'],
        [/^Welcome back, (.+)\\. Where should we pick up\\?$/, name => '歡迎回來，' + name + '。要從哪裡繼續？'],
        [/^Good to see you, (.+)\\. What's next\\?$/, name => '很高興見到你，' + name + '。接下來要做什麼？']
    ];

    const sshConnectionStatusRules = [
        [/^Checking (.+)…$/, '正在檢查 ', '…'],
        [/^Downloading the Antigravity server on (.+)…$/, '正在下載 Antigravity 伺服器至 ', '…'],
        [/^Installed the Antigravity server on (.+)[.]$/, '已在 ', ' 安裝 Antigravity 伺服器。'],
        [/^Starting the Antigravity server on (.+)…$/, '正在啟動以下主機上的 Antigravity 伺服器：', '…'],
        [/^Connecting to the running server on (.+)…$/, '正在連線至以下主機上執行中的伺服器：', '…'],
        [/^Restarting the Antigravity server on (.+)…$/, '正在重新啟動以下主機上的 Antigravity 伺服器：', '…'],
        [/^Connecting to (.+)…$/, '正在連線至 ', '…']
    ];

    const sshExtendedConnectionStatusRules = [
        [/^Waiting for another window to finish installing on (.+)…$/, match => '正在等待另一個視窗完成 ' + match[1] + ' 上的安裝…'],
        [/^Replacing an invalid server binary on (.+)…$/, match => '正在替換 ' + match[1] + ' 上無效的伺服器執行檔…'],
        [/^Checking whether another host still runs your Antigravity server…$/, match => '正在檢查其他主機是否仍在執行您的 Antigravity 伺服器…'],
        [/^Moving the Antigravity server to (.+)…$/, match => '正在將 Antigravity 伺服器移至 ' + match[1] + '…']
    ];

    const sshDisconnectedHeadingRules = [
        [/^Reconnecting to (.+)…$/, match => '正在重新連線至 ' + match[1] + '…'],
        [/^Disconnected from (.+)$/, match => '已中斷與 ' + match[1] + ' 的連線']
    ];

    const sshDisconnectedBodyRules = [
        [/^This window opens it again once it has started\\.$/, match => '伺服器啟動後，此視窗會再次開啟。'],
        [/^Its server on (.+) stopped, and its agents with it\\.$/, match => match[1] + ' 上的伺服器已停止，其 Agent 也一併停止。'],
        [/^Agents keep running on (.+) unless its server stopped\\.$/, match => '除非伺服器已停止，否則 Agent 仍會在 ' + match[1] + ' 上執行。'],
        [/^Agents keep running on (.+)\\.$/, match => 'Agent 仍會在 ' + match[1] + ' 上執行。'],
        [/^Its agents on (.+) stopped with it\\.$/, match => match[1] + ' 上的 Agent 已隨伺服器一併停止。']
    ];

    function formatLimitDuration(value, abbreviated) {
        const match = abbreviated
            ? value.match(/^(\\d+)\\s*([dhm])(?:\\s+(\\d+)\\s*([dhm]))?(?:\\s+(\\d+)\\s*([dhm]))?$/i)
            : value.match(/^(\\d+)\\s+(days?|hours?|minutes?)(?:,\\s*(\\d+)\\s+(days?|hours?|minutes?))?(?:,\\s*(\\d+)\\s+(days?|hours?|minutes?))?$/i);
        if (!match) return null;

        const units = abbreviated
            ? { d: ['天', 0], h: ['小時', 1], m: ['分鐘', 2] }
            : { day: ['天', 0], hour: ['小時', 1], minute: ['分鐘', 2] };
        const parts = [];
        let previousOrder = -1;
        for (let i = 1; i < match.length; i += 2) {
            if (!match[i]) continue;
            const unit = match[i + 1].toLowerCase().replace(/s$/, '');
            const [label, order] = units[unit];
            if (order <= previousOrder) return null;
            parts.push(match[i] + ' ' + label);
            previousOrder = order;
        }
        return parts.join(' ');
    }

    function isInBlockedZone(node) {
        let curr = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
        let depth = 0;

        while (curr && depth < 12) {
            if (curr.nodeType === Node.ELEMENT_NODE) {
                const tag = curr.tagName.toUpperCase();
                if (BLOCKED_TAGS.includes(tag)) return true;
                if (curr.getAttribute('contenteditable') === 'true') return true;

                const className = curr.className || '';
                if (typeof className === 'string' && BLOCKED_CLASSES.some(cls => className.includes(cls))) {
                    return true;
                }
            }

            curr = curr.parentElement || (curr.parentNode && curr.parentNode.host);
            depth++;
        }

        return false;
    }

    function translateString(originalVal) {
        if (!originalVal || typeof originalVal !== 'string') return originalVal;
        const cancelShortcutTranslation = translateCancelShortcut(originalVal);
        if (cancelShortcutTranslation !== null) return cancelShortcutTranslation;
        const valNorm = norm(originalVal);
        if (!valNorm) return originalVal;
        if (conversationControlLabels[valNorm]) return conversationControlLabels[valNorm];
        const breakdownCountMatch = valNorm.match(/^Show ([0-9]+) breakdowns?$/);
        if (breakdownCountMatch) {
            return '顯示 ' + breakdownCountMatch[1] + ' 項明細';
        }
        for (const [pattern, translate] of sshExtendedConnectionStatusRules) {
            const match = valNorm.match(pattern);
            if (match) return translate(match);
        }
        for (const [pattern, translate] of sshDisconnectedHeadingRules) {
            const match = valNorm.match(pattern);
            if (match) return translate(match);
        }
        for (const [pattern, translate] of sshDisconnectedBodyRules) {
            const match = valNorm.match(pattern);
            if (match) return translate(match);
        }
        for (const [pattern, prefix, suffix] of sshConnectionStatusRules) {
            const match = valNorm.match(pattern);
            if (match) return prefix + match[1] + suffix;
        }
        const weeklyCountdown = valNorm.match(/^Weekly limit,\\s*resets in (.+)$/i);
        if (weeklyCountdown) {
            const duration = formatLimitDuration(weeklyCountdown[1], true);
            return duration ? '每週限制，' + duration + '後重置' : originalVal;
        }
        const resetCountdown = valNorm.match(/^Resets in (.+)$/i);
        if (resetCountdown) {
            const duration = formatLimitDuration(resetCountdown[1], true);
            return duration ? duration + '後重置' : originalVal;
        }
        const refreshCountdown = valNorm.match(/^You have used some of your (weekly|5-hour) limit, it will fully refresh in (.+)\\.$/i);
        if (refreshCountdown) {
            const duration = formatLimitDuration(refreshCountdown[2], false);
            if (!duration) return originalVal;
            const limit = refreshCountdown[1].toLowerCase() === 'weekly' ? '每週' : '五小時';
            return '您已使用部分' + limit + '額度，將於 ' + duration + '後完全恢復。';
        }
        for (const [pattern, translate] of greetingRules) {
            const match = valNorm.match(pattern);
            if (match) return translate(match[1]);
        }
        
        const valLower = valNorm.toLowerCase();
        let newVal = originalVal;

        if (map.has(valNorm)) {
            newVal = map.get(valNorm);
        } else if (lowerMap.has(valLower)) {
            newVal = lowerMap.get(valLower);
        } else if (originalVal.startsWith('Replace secret:')) {
            const replaceSecretTranslation = map.get('Replace secret:');
            if (replaceSecretTranslation) {
                newVal = replaceSecretTranslation + originalVal.slice('Replace secret:'.length);
            }
        } else {
            const shortcutMatch = valNorm.match(/^(.+?)(\\s+(?:↵|⏎|Enter|Return))$/);
            if (shortcutMatch) {
                const label = shortcutMatch[1];
                const labelLower = label.toLowerCase();
                if (map.has(label)) {
                    newVal = map.get(label) + shortcutMatch[2];
                } else if (lowerMap.has(labelLower)) {
                    newVal = lowerMap.get(labelLower) + shortcutMatch[2];
                }
            }
            if (newVal === originalVal) {
                for (const [key, translated] of longEntries) {
                    if (key.length > 20 && valNorm.includes(key)) {
                        newVal = newVal.split(key).join(translated);
                    }
                }
            }
        }
        if (newVal === originalVal) {
            const selectEnvironmentTranslation = map.get('Select Environment') || '選擇環境';
            const deleteProjectMatch = valNorm.match(/^Permanently delete (.+?) including (\\d+) active conversations? and (\\d+) archived conversations?\\.$/);
            if (valNorm.includes('Select Environment')) {
                newVal = originalVal.replace('Select Environment', selectEnvironmentTranslation);
            } else if (deleteProjectMatch) {
                newVal = '永久刪除 ' + deleteProjectMatch[1] + '，包括 ' + deleteProjectMatch[2] + ' 個進行中對話以及 ' + deleteProjectMatch[3] + ' 個已封存對話。';
            } else {
                const deleteProjectPrefixMatch = valNorm.match(/^Permanently delete (.+)$/);
                const activeConversationsMatch = valNorm.match(/^(\\d+) active conversations?$/);
                const archivedConversationsMatch = valNorm.match(/^(\\d+) archived conversations?$/);

                if (deleteProjectPrefixMatch) {
                    newVal = '永久刪除 ' + deleteProjectPrefixMatch[1];
                } else if (activeConversationsMatch) {
                    newVal = activeConversationsMatch[1] + ' 個進行中對話';
                } else if (archivedConversationsMatch) {
                    newVal = archivedConversationsMatch[1] + ' 個已封存對話';
                } else if (valNorm === 'including') {
                    newVal = '，包括';
                } else if (valNorm === 'and') {
                    newVal = '以及';
                }
            }
        }
        return newVal;
    }

    function isTranslatablePlaceholderElement(el) {
        if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
        const tag = el.tagName.toUpperCase();
        return tag === 'TEXTAREA' || (tag === 'INPUT'
            && (['search', 'text'].includes((el.getAttribute('type') || 'text').toLowerCase())
                || ((el.getAttribute('type') || '').toLowerCase() === 'password'
                    && el.getAttribute('placeholder') === 'Paste secret key (hidden after saving)')));
    }

    function translateAttributes(el) {
        if (!el || el.nodeType !== Node.ELEMENT_NODE) return;
        const tag = el.tagName.toUpperCase();
        const canTranslatePlaceholder = isTranslatablePlaceholderElement(el);
        if (BLOCKED_TAGS.includes(tag) && !canTranslatePlaceholder) return;
        const className = el.className || '';
        if (canTranslatePlaceholder && (el.getAttribute('contenteditable') === 'true'
            || (typeof className === 'string' && BLOCKED_CLASSES.some(cls => className.includes(cls))))) return;
        if (isInBlockedZone(canTranslatePlaceholder ? (el.parentElement || el) : el)) return;

        for (const attr of ['placeholder', 'title', 'aria-label']) {
            if ((tag === 'INPUT' || tag === 'TEXTAREA') && attr !== 'placeholder') continue;
            const v = el.getAttribute(attr);
            if (!v) continue;
            const t = norm(v);
            const cancelShortcutTranslation = translateCancelShortcut(v);
            if (cancelShortcutTranslation !== null) {
                el.setAttribute(attr, cancelShortcutTranslation);
            } else if (conversationControlLabels[t]) {
                el.setAttribute(attr, conversationControlLabels[t]);
            } else if (map.has(t)) {
                el.setAttribute(attr, map.get(t));
            } else if (lowerMap.has(t.toLowerCase())) {
                el.setAttribute(attr, lowerMap.get(t.toLowerCase()));
            }
        }
    }

    function isApprovalNoTextNode(node) {
        if (!/^\\s*(?:4\\s+)?No\\s*$/.test(node.nodeValue || '') || !node.parentElement) return false;
        const placeholder = map.get('(tell the agent what to do instead)');
        let option = node.parentElement;
        for (let depth = 0; option && depth < 4; depth++, option = option.parentElement) {
            const hasPlaceholder = Array.from(option.querySelectorAll('input[placeholder], textarea[placeholder]')).some(el => {
                const value = el.getAttribute('placeholder');
                return value === '(tell the agent what to do instead)' || value === placeholder;
            });
            if (hasPlaceholder) {
                return option.querySelectorAll('[role="radio"], input[type="radio"]').length <= 1;
            }
        }
        return false;
    }

    function sweepAttributes(root) {
        if (!root || !root.querySelectorAll) return;
        const els = root.querySelectorAll('[title], [aria-label], [placeholder]');
        for (const el of els) {
            translateAttributes(el);
        }
    }

    const splitTextTranslationKeys = new Set([
        'No Projects found',
        'No automations yet'
    ]);

    const splitTextTranslationKeysLower = new Set(
        [...splitTextTranslationKeys].map(key => key.toLowerCase())
    );

    function translateSplitTextElement(el) {
        if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
        if (isInBlockedZone(el)) return false;
        if (el.matches && el.matches('button, input, textarea, select, option, [role="button"], [contenteditable="true"]')) return false;
        if (el.querySelector('button, input, textarea, select, option, svg, canvas, [contenteditable="true"]')) return false;

        const normalized = norm(el.textContent || '');
        if (!splitTextTranslationKeysLower.has(normalized.toLowerCase())) return false;

        const translated = map.get(normalized) || lowerMap.get(normalized.toLowerCase());
        if (!translated || translated === normalized) return false;

        const textNodes = [];
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
            const current = walker.currentNode;
            if (!current.nodeValue || !current.nodeValue.trim()) continue;
            if (isInBlockedZone(current) || isConversationBodyNode(current)) return false;
            textNodes.push(current);
        }

        if (textNodes.length < 2 || textNodes.length > 4) return false;

        textNodes[0].nodeValue = translated;
        done.add(textNodes[0]);
        setTimeout(() => done.delete(textNodes[0]), 1000);

        for (let i = 1; i < textNodes.length; i++) {
            textNodes[i].nodeValue = '';
            done.add(textNodes[i]);
            setTimeout(() => done.delete(textNodes[i]), 1000);
        }

        return true;
    }

    const splitPhraseRules = [
        {
            key: 'when working in this project.',
            pattern: /when\\s*working\\s*in\\s*this\\s*project\\s*\\./i
        },
        {
            key: 'when working in these conversations.',
            pattern: /when\\s*working\\s*in\\s*these\\s*conversations\\s*\\./i
        },
        {
            key: 'This project is managed by the Swarm automation and can only be deleted by deleting that automation.',
            pattern: /This\\s*(?:project|專案)\\s*is\\s*managed\\s*by\\s*the\\s*Swarm\\s*automation\\s*and\\s*can\\s*only\\s*be\\s*deleted\\s*by\\s*deleting\\s*that\\s*automation\\s*\\./i
        },
        {
            key: 'Modified in',
            pattern: /\\bModified\\s+in\\b/i
        }
    ];
    const splitPhraseFragmentPattern = /\\b(?:when|working|in|this|project|these|conversations|Swarm|automation|Modified)\\b|專案/i;
    const splitPhraseInteractiveSelector = 'a, button, input, textarea, select, option, [role="link"], [role="button"], [contenteditable="true"]';
    const splitPhraseMaxParentTextLength = 400;
    const splitPhraseMaxParentDepth = 4;

    function translateSplitPhraseTextNode(node) {
        if (!node || node.nodeType !== Node.TEXT_NODE || isInBlockedZone(node)) return false;

        let parent = node.parentElement;
        for (let depth = 0; parent && depth < splitPhraseMaxParentDepth; depth++) {
            if (isInBlockedZone(parent) || isConversationBodyNode(parent)) return false;

            const parentText = parent.textContent || '';
            if (parentText.length > splitPhraseMaxParentTextLength) break;
            const matchedRule = splitPhraseRules.find(rule => rule.pattern.test(parentText));
            if (!matchedRule) {
                parent = parent.parentElement;
                continue;
            }

            const textNodes = [];
            let offset = 0;
            const walker = document.createTreeWalker(parent, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
                const current = walker.currentNode;
                if (isConversationBodyNode(current)) return false;
                const value = current.nodeValue || '';
                textNodes.push({ node: current, start: offset, end: offset + value.length });
                offset += value.length;
            }

            const combinedText = textNodes.map(entry => entry.node.nodeValue || '').join('');
            const match = combinedText.match(matchedRule.pattern);
            if (!match || match.index === undefined) {
                parent = parent.parentElement;
                continue;
            }

            const translated = map.get(matchedRule.key)
                || lowerMap.get(matchedRule.key.toLowerCase());
            if (!translated) return false;

            const matchStart = match.index;
            const matchEnd = matchStart + match[0].length;
            const matchedNodes = textNodes.filter(entry => entry.start < matchEnd && entry.end > matchStart);
            if (!matchedNodes.length) return false;

            for (const entry of matchedNodes) {
                const entryParent = entry.node.parentElement;
                if (entryParent && entryParent.closest(splitPhraseInteractiveSelector)) return false;
            }

            let replacementWritten = false;
            for (const entry of matchedNodes) {
                const value = entry.node.nodeValue || '';
                const localStart = Math.max(matchStart, entry.start) - entry.start;
                const localEnd = Math.min(matchEnd, entry.end) - entry.start;
                const replacement = replacementWritten ? '' : translated;
                replacementWritten = true;
                entry.node.nodeValue = value.slice(0, localStart) + replacement + value.slice(localEnd);
                done.add(entry.node);
                setTimeout(() => done.delete(entry.node), 1000);
            }

            return true;
        }

        return false;
    }

    function translateAutomationProjectNotice(node) {
        if (!node || node.nodeType !== Node.TEXT_NODE || isInBlockedZone(node)) return false;

        const notices = [
            {
                key: 'This project was created for the {automation} automation.',
                pattern: /(This\\s+(?:project|專案)\\s+was\\s+created\\s+for\\s+the\\s+)(.+?)(\\s+automation\\.)/i
            },
            {
                key: 'This project is managed by the {automation} automation and can only be deleted by deleting that automation.',
                pattern: /(This\\s+(?:project|專案)\\s+is\\s+managed\\s+by\\s+the\\s+)(.+?)(\\s+automation\\s+and\\s+can\\s+only\\s+be\\s+deleted\\s+by\\s+deleting\\s+that\\s+automation\\.)/i
            }
        ];

        let parent = node.parentElement;
        for (let depth = 0; parent && depth < splitPhraseMaxParentDepth; depth++) {
            if (isInBlockedZone(parent) || isConversationBodyNode(parent)) return false;
            const parentText = parent.textContent || '';
            if (parentText.length > splitPhraseMaxParentTextLength) break;
            let match;
            let template;
            for (const notice of notices) {
                const translation = map.get(notice.key);
                if (!translation || !translation.includes('{automation}')) continue;
                const candidate = parentText.match(notice.pattern);
                if (candidate) {
                    match = candidate;
                    template = translation;
                    break;
                }
            }
            if (!match || match.index === undefined) {
                parent = parent.parentElement;
                continue;
            }
            const [prefixTranslation, suffixTranslation] = template.split('{automation}');

            const textNodes = [];
            let offset = 0;
            const walker = document.createTreeWalker(parent, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
                const current = walker.currentNode;
                if (isConversationBodyNode(current)) return false;
                const value = current.nodeValue || '';
                textNodes.push({ node: current, start: offset, end: offset + value.length });
                offset += value.length;
            }

            const prefixStart = match.index;
            const prefixEnd = prefixStart + match[1].length;
            const suffixStart = prefixEnd + match[2].length;
            const suffixEnd = suffixStart + match[3].length;
            const prefixNodes = textNodes.filter(entry => entry.start < prefixEnd && entry.end > prefixStart);
            const suffixNodes = textNodes.filter(entry => entry.start < suffixEnd && entry.end > suffixStart);
            if (!prefixNodes.length || !suffixNodes.length) return false;
            if ([...prefixNodes, ...suffixNodes].some(entry => entry.node.parentElement?.closest(splitPhraseInteractiveSelector))) return false;

            const replaceSpan = (entries, start, end, replacement) => {
                let written = false;
                for (const entry of entries) {
                    const value = entry.node.nodeValue || '';
                    const localStart = Math.max(start, entry.start) - entry.start;
                    const localEnd = Math.min(end, entry.end) - entry.start;
                    entry.node.nodeValue = value.slice(0, localStart) + (written ? '' : replacement) + value.slice(localEnd);
                    written = true;
                    done.add(entry.node);
                    setTimeout(() => done.delete(entry.node), 1000);
                }
            };

            replaceSpan(suffixNodes, suffixStart, suffixEnd, suffixTranslation);
            replaceSpan(prefixNodes, prefixStart, prefixEnd, prefixTranslation);
            return true;
        }

        return false;
    }

    function hasTranslatableEnglishText(node) {
        if (!node) return false;
        const text = node.textContent || '';
        if (!text) return false;
        
        for (const [key, translated] of map.entries()) {
            if (key.length >= 3 && key !== translated && text.includes(key)) {
                return true;
            }
        }
        for (const [key, translated] of longEntries) {
            if (key.length >= 3 && key !== translated && text.includes(key)) {
                return true;
            }
        }
        return false;
    }

    function translateTooltipNodeWithReadyCheck(node, attempt = 1) {
        try {
            translateNode(node);
            translateAttributes(node);
            sweepAttributes(node);
        } finally {
            try {
                if (node.nodeType === Node.ELEMENT_NODE) {
                    const checkAndSetReady = () => {
                        let hasEnglish = false;
                        if (node.matches && node.matches('.react-tooltip-content-wrapper, [class*="react-tooltip" i]')) {
                            if (hasTranslatableEnglishText(node)) hasEnglish = true;
                        } else {
                            const subTooltips = node.querySelectorAll('.react-tooltip-content-wrapper, [class*="react-tooltip" i]');
                            for (const t of subTooltips) {
                                if (hasTranslatableEnglishText(t)) hasEnglish = true;
                            }
                        }
                        
                        if (hasEnglish && attempt <= 5) {
                            requestAnimationFrame(() => {
                                translateTooltipNodeWithReadyCheck(node, attempt + 1);
                            });
                        } else {
                            if (node.matches && node.matches('.react-tooltip-content-wrapper, [class*="react-tooltip" i]')) {
                                node.setAttribute('data-ag-tooltip-ready', 'true');
                            }
                            const subTooltips = node.querySelectorAll('.react-tooltip-content-wrapper, [class*="react-tooltip" i]');
                            for (const t of subTooltips) {
                                t.setAttribute('data-ag-tooltip-ready', 'true');
                            }
                        }
                    };
                    checkAndSetReady();
                }
            } catch (e) {}
        }
    }

    function translateTooltipPortals() {
        try {
            const portals = document.querySelectorAll(tooltipPortalSelectors.join(', '));
            for (const portal of portals) {
                if (!isInBlockedZone(portal)) {
                    if (portal.matches('.react-tooltip-content-wrapper, [class*="react-tooltip" i]')) {
                        translateTooltipNodeWithReadyCheck(portal);
                    } else {
                        translateNode(portal);
                        translateAttributes(portal);
                        sweepAttributes(portal);
                    }
                }
            }
        } catch (e) {}
    }

    function translateAroundPointer(e) {
        try {
            let el = e.target;
            while (el && el !== document.body) {
                translateAttributes(el);
                el = el.parentElement;
            }

            if (e.clientX !== undefined && e.clientY !== undefined) {
                const elsUnderPointer = document.elementsFromPoint(e.clientX, e.clientY);
                for (const elem of elsUnderPointer) {
                    translateAttributes(elem);
                }
            }

        } catch (err) {}
    }

    function isConversationBodyNode(node) {
        const el = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
        if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
        if (el.closest('[data-base-ui-portal] [role="tooltip"]')) return false;
        if (el.closest('button, [role="button"]')) return false;
        return !!el.closest(
            '[data-testid="agent-response"] [data-markdown-root], '
            + '[data-testid="user-message-content"] div.whitespace-pre-wrap[data-quotable]'
        );
    }

    function translateNode(node) {
        try {
            if (!node) return;
            if (node.nodeType === Node.TEXT_NODE && isConversationBodyNode(node)) return;
            if (done.has(node)) {
                if (node.nodeType !== Node.TEXT_NODE) return;
                const currentValue = node.nodeValue || '';
                if (translateString(currentValue) === currentValue && !splitPhraseFragmentPattern.test(currentValue)) return;
                done.delete(node);
            }

            if (node.nodeType === Node.ELEMENT_NODE) {
                translateAttributes(node);
                if (!isConversationBodyNode(node) && translateSplitTextElement(node)) return;
                if (node.shadowRoot) translateNode(node.shadowRoot);
                for (const child of node.childNodes) translateNode(child);
                return;
            }

            if (node.nodeType === Node.TEXT_NODE) {
                const originalVal = node.nodeValue;
                if (!originalVal || originalVal.trim().length < 1) return;
                if (isInBlockedZone(node)) return;
                if (translateSplitTextElement(node.parentElement)) return;
                const hasSplitPhraseFragment = splitPhraseFragmentPattern.test(originalVal);
                if (hasSplitPhraseFragment && translateAutomationProjectNotice(node)) return;
                if (hasSplitPhraseFragment && translateSplitPhraseTextNode(node)) return;

                let newVal = isApprovalNoTextNode(node)
                    ? originalVal.replace(/No(?=\\s*$)/, '否')
                    : translateString(originalVal);

                if (newVal === originalVal && !hasSplitPhraseFragment && translateSplitPhraseTextNode(node)) return;

                if (newVal !== originalVal) {
                    node.nodeValue = newVal;
                    done.add(node);
                    setTimeout(() => done.delete(node), 1000);
                }
            }
        } catch (e) {}
    }

    const pendingTextNodes = new Set();
    let textFramePending = false;
    function queueTextNode(node) {
        pendingTextNodes.add(node);
        if (textFramePending) return;
        textFramePending = true;
        requestAnimationFrame(() => {
            const nodes = [...pendingTextNodes];
            pendingTextNodes.clear();
            textFramePending = false;
            for (const textNode of nodes) translateNode(textNode);
        });
    }

    function shouldTranslateTextImmediately(el) {
        if (!el || el.nodeType !== Node.ELEMENT_NODE || !el.closest) return true;
        try {
            return !!el.closest('[data-base-ui-portal], ' + tooltipPortalSelectors.join(', '));
        } catch (e) {
            return true;
        }
    }

    const observer = new MutationObserver(mutations => {
        for (const m of mutations) {
            if (m.type === 'childList') {
                for (const n of m.addedNodes) {
                    if (n.nodeType === Node.TEXT_NODE) {
                        if (shouldTranslateTextImmediately(m.target)) {
                            translateNode(n);
                        } else if (!isConversationBodyNode(n)) {
                            queueTextNode(n);
                        }
                    } else {
                        translateNode(n);
                    }
                    if (n.nodeType === Node.ELEMENT_NODE) {
                        try {
                            if (n.matches && n.matches('.react-tooltip-content-wrapper, [class*="react-tooltip" i]')) {
                                n.removeAttribute('data-ag-tooltip-ready');
                                translateTooltipNodeWithReadyCheck(n);
                            } else if (n.querySelector && n.querySelector('.react-tooltip-content-wrapper, [class*="react-tooltip" i]')) {
                                const tooltips = n.querySelectorAll('.react-tooltip-content-wrapper, [class*="react-tooltip" i]');
                                for (const t of tooltips) {
                                    t.removeAttribute('data-ag-tooltip-ready');
                                    translateTooltipNodeWithReadyCheck(t);
                                }
                            }

                            if (n.matches && n.matches(tooltipPortalSelectors.join(', '))) {
                                sweepAttributes(n);
                            }
                            if (n.querySelectorAll) {
                                for (const tooltip of n.querySelectorAll(tooltipPortalSelectors.join(', '))) {
                                    translateNode(tooltip);
                                    sweepAttributes(tooltip);
                                }
                            }
                        } catch(e) {}
                    }
                }
            } else if (m.type === 'characterData') {
                if (m.target.nodeType === Node.TEXT_NODE) {
                    if (shouldTranslateTextImmediately(m.target.parentElement)) {
                        translateNode(m.target);
                    } else if (!isConversationBodyNode(m.target)) {
                        queueTextNode(m.target);
                    }
                } else {
                    translateNode(m.target);
                }
            } else if (m.type === 'attributes') {
                const el = m.target;
                if (!el || el.nodeType !== Node.ELEMENT_NODE) continue;
                const attr = m.attributeName;
                const canTranslatePlaceholder = attr === 'placeholder' && isTranslatablePlaceholderElement(el);
                const className = el.className || '';
                if (canTranslatePlaceholder && (el.getAttribute('contenteditable') === 'true'
                    || (typeof className === 'string' && BLOCKED_CLASSES.some(cls => className.includes(cls))))) continue;
                if (isInBlockedZone(canTranslatePlaceholder ? (el.parentElement || el) : el)) continue;
                if (attr === 'title' || attr === 'aria-label' || attr === 'placeholder') {
                    const v = el.getAttribute(attr);
                    if (v) {
                        const translated = translateString(v);
                        if (translated !== v) {
                            el.setAttribute(attr, translated);
                        }
                    }
                }
            }
        }
    });

    const obsOpts = { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['title', 'aria-label', 'placeholder'] };

    let initialTooltipScanDone = false;
    const startEngine = () => {
        const target = document.body || document.documentElement;
        if (!target) return;

        try {
            observer.observe(target, obsOpts);
            translateNode(target);
            sweepAttributes(target);
            if (!initialTooltipScanDone) {
                initialTooltipScanDone = true;
                translateTooltipPortals();
            }
        } catch (e) {}
    };

    const origAttachShadow = Element.prototype.attachShadow;
    Element.prototype.attachShadow = function() {
        const sr = origAttachShadow.apply(this, arguments);
        try { observer.observe(sr, obsOpts); } catch (e) {}
        return sr;
    };

    const origSetAttribute = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function(name, value) {
        if (typeof value === 'string' && (name === 'title' || name === 'aria-label' || name === 'placeholder')) {
            const canTranslatePlaceholder = name === 'placeholder' && isTranslatablePlaceholderElement(this);
            const className = this.className || '';
            if (!(canTranslatePlaceholder && (this.getAttribute('contenteditable') === 'true'
                || (typeof className === 'string' && BLOCKED_CLASSES.some(cls => className.includes(cls)))))
                && !isInBlockedZone(canTranslatePlaceholder ? (this.parentElement || this) : this)
                && (!BLOCKED_TAGS.includes(this.tagName.toUpperCase()) || canTranslatePlaceholder)) {
                const translated = translateString(value);
                return origSetAttribute.call(this, name, translated);
            }
        }
        return origSetAttribute.call(this, name, value);
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', startEngine);
    } else {
        startEngine();
    }

    window.addEventListener('load', startEngine);
    setTimeout(startEngine, 100);
    setTimeout(startEngine, 300);
    setTimeout(startEngine, 1000);
    setTimeout(startEngine, 3000);
    setTimeout(startEngine, 6000);

    document.addEventListener('pointerover', translateAroundPointer, true);
    document.addEventListener('focusin', translateAroundPointer, true);
})();
${SIGNATURE_END}`;

    return jsSource
        .replace('DICT_PLACEHOLDER', dictJson)
        .replace('REPLACEMENT_ENTRIES_PLACEHOLDER', entriesJson);
}

function cleanJsContent(content) {
    const regex = new RegExp(escapeRegExp(SIGNATURE_START) + '[\\s\\S]*?' + escapeRegExp(SIGNATURE_END), 'g');
    return content.replace(regex, '');
}

function cleanMenuJsContent(content) {
    const startMarks = [
        '/* --- MENU TRANSLATION START --- */',
        '// =========================================='
    ];
    const endMarks = [
        '/* --- MENU TRANSLATION END --- */',
        'translateMenu(menu.items);'
    ];

    let cleaned = content;

    for (const startMark of startMarks) {
        const startIdx = cleaned.indexOf(startMark);
        if (startIdx === -1) continue;

        let endIdx = -1;
        let endMarkUsed = '';

        for (const endMark of endMarks) {
            const idx = cleaned.indexOf(endMark, startIdx);
            if (idx !== -1 && (endIdx === -1 || idx < endIdx)) {
                endIdx = idx;
                endMarkUsed = endMark;
            }
        }

        if (endIdx !== -1 && startIdx < endIdx) {
            cleaned = cleaned.substring(0, startIdx) + cleaned.substring(endIdx + endMarkUsed.length);
        }
    }

    return cleaned;
}

function cleanTrayJsContent(content) {
    const startMark = '/* --- TRAY TRANSLATION START --- */';
    const endMark = '/* --- TRAY TRANSLATION END --- */';
    const startIdx = content.indexOf(startMark);
    const endIdx = content.indexOf(endMark);

    if (startIdx !== -1 && endIdx !== -1 && startIdx < endIdx) {
        return content.substring(0, startIdx) + content.substring(endIdx + endMark.length);
    }

    return content;
}

function escapeRegExp(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function closeAntigravityProcesses() {
    console.log('[1] 正在關閉 Antigravity，以避免檔案被占用...');

    try {
        if (process.platform === 'win32') {
            child_process.execSync('taskkill /f /im Antigravity.exe /t >nul 2>nul');
        } else {
            child_process.execSync('pkill -f Antigravity > /dev/null 2>&1');
        }
    } catch (e) {}

    const start = Date.now();
    while (Date.now() - start < 1500) {}
}

function countWindowsAntigravityProcesses() {
    const script = '$ErrorActionPreference = "Stop"; try { $processes = @(Get-CimInstance Win32_Process -Filter "Name = \'Antigravity.exe\'"); [Console]::Out.WriteLine($processes.Count) } catch { [Console]::Error.WriteLine($_.Exception.Message); exit 1 }';
    const output = child_process.execFileSync('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script], {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 5000
    }).trim();
    if (!/^\d+$/.test(output)) throw new Error('程序查詢未回傳有效數量');
    return Number(output);
}

function listWindowsAntigravityUpdaterProcesses(installDir) {
    const script = '$ErrorActionPreference = "Stop"; [Console]::OutputEncoding = [System.Text.Encoding]::UTF8; try { $processes = @(Get-CimInstance Win32_Process | Select-Object ProcessId, Name, ExecutablePath, CommandLine); [Console]::Out.Write((ConvertTo-Json -InputObject $processes -Compress)) } catch { [Console]::Error.WriteLine($_.Exception.Message); exit 1 }';
    const output = child_process.execFileSync('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script], {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 5000
    }).trim();
    if (!output) throw new Error('程序查詢未回傳資料');

    let processes;
    try {
        processes = JSON.parse(output);
    } catch (e) {
        throw new Error(`程序查詢輸出無法解析：${e.message}`);
    }
    if (!Array.isArray(processes)) throw new Error('程序查詢未回傳有效清單');

    const normalizedInstallDir = path.resolve(installDir).toLowerCase();
    return processes.filter(processInfo => {
        if (!processInfo || typeof processInfo !== 'object'
            || !Number.isInteger(processInfo.ProcessId)
            || typeof processInfo.Name !== 'string'
            || !Object.prototype.hasOwnProperty.call(processInfo, 'ExecutablePath')
            || !Object.prototype.hasOwnProperty.call(processInfo, 'CommandLine')
            || (processInfo.ExecutablePath !== null && typeof processInfo.ExecutablePath !== 'string')
            || (processInfo.CommandLine !== null && typeof processInfo.CommandLine !== 'string')) {
            throw new Error('程序查詢回傳無效欄位');
        }

        const processText = `${processInfo.Name}\n${processInfo.ExecutablePath || ''}\n${processInfo.CommandLine || ''}`;
        const hasUpdaterSignature = /(?:^|[\\\/\s"'])(?:Update|Updater)\.exe(?:$|[\s"'])/i.test(processText)
            || /\bSquirrel\b[\s\S]*\bUpdat(?:e|er|ed|ing)\b|\bUpdat(?:e|er|ed|ing)\b[\s\S]*\bSquirrel\b/i.test(processText)
            || /(?:^|[\\\/\s"'])installer\.exe(?:$|[\s"'])[\s\S]*(?:^|[\s"'])(?:--updated(?:$|[\s"'])|--package-file=)/i.test(processText);
        if (!hasUpdaterSignature) return false;

        const ownershipValues = [processInfo.ExecutablePath, processInfo.CommandLine]
            .filter(value => value !== null && value.trim() !== '');
        if (ownershipValues.length === 0) {
            throw new Error(`無法確認更新程序 PID ${processInfo.ProcessId} 的歸屬`);
        }
        return ownershipValues.some(value => {
            const normalizedValue = value.toLowerCase();
            return normalizedValue.includes(normalizedInstallDir)
                || normalizedValue.includes('antigravity')
                || normalizedValue.includes('com.google.antigravity');
        });
    });
}

function readWindowsExeFileVersion(filePath) {
    const script = '$ErrorActionPreference = "Stop"; try { $filePath = [Environment]::GetEnvironmentVariable("ANTIGRAVITY_VERSION_FILE", "Process"); if ([string]::IsNullOrWhiteSpace($filePath)) { throw "Missing file path" }; $item = Get-Item -LiteralPath $filePath -ErrorAction Stop; if ($item.PSIsContainer) { throw "Path is not a file" }; [Console]::Out.Write($item.VersionInfo.FileVersion) } catch { [Console]::Error.WriteLine($_.Exception.Message); exit 1 }';
    const version = child_process.execFileSync('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script], {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 5000,
        env: { ...process.env, ANTIGRAVITY_VERSION_FILE: filePath }
    }).trim();
    if (!/^\d+(?:\.\d+){1,3}$/.test(version)) throw new Error(`Invalid FileVersion: ${version}`);
    return version;
}

function compareWindowsFileVersions(left, right) {
    const leftParts = left.split('.').map(BigInt);
    const rightParts = right.split('.').map(BigInt);
    for (let index = 0; index < 4; index++) {
        const difference = (leftParts[index] || 0n) - (rightParts[index] || 0n);
        if (difference !== 0n) return difference > 0n ? 1 : -1;
    }
    return 0;
}

function hasValidWindowsPendingUpdate(installDir) {
    const updateConfig = fs.readFileSync(path.join(installDir, 'resources', 'app-update.yml'), 'utf8');
    const cacheNameMatch = updateConfig.match(/^[ \t]*updaterCacheDirName[ \t]*:[ \t]*(?:"([^"\r\n]+)"|'([^'\r\n]+)'|([^#\r\n]+?))[ \t]*(?:#.*)?$/m);
    if (!cacheNameMatch) throw new Error('app-update.yml 缺少有效的 updaterCacheDirName');

    const updaterCacheDirName = (cacheNameMatch[1] || cacheNameMatch[2] || cacheNameMatch[3]).trim();
    if (!updaterCacheDirName || path.win32.basename(updaterCacheDirName) !== updaterCacheDirName
        || path.win32.isAbsolute(updaterCacheDirName) || updaterCacheDirName.includes(':')
        || updaterCacheDirName === '.' || updaterCacheDirName === '..') {
        throw new Error('app-update.yml 的 updaterCacheDirName 不安全');
    }
    if (!process.env.LOCALAPPDATA) throw new Error('找不到 LOCALAPPDATA');

    const pendingDir = path.join(process.env.LOCALAPPDATA, updaterCacheDirName, 'pending');
    let pendingStat;
    try {
        pendingStat = fs.lstatSync(pendingDir);
    } catch (error) {
        if (error.code === 'ENOENT') return false;
        throw error;
    }
    if (!pendingStat.isDirectory()) throw new Error('pending 路徑不是目錄');

    const updateInfoPath = path.join(pendingDir, 'update-info.json');
    if (!fs.existsSync(updateInfoPath)) throw new Error('pending 缺少 update-info.json');

    let updateInfo;
    try {
        updateInfo = JSON.parse(fs.readFileSync(updateInfoPath, 'utf8'));
    } catch (error) {
        throw new Error(`update-info.json 無法解析：${error.message}`);
    }
    if (!updateInfo || Array.isArray(updateInfo) || typeof updateInfo !== 'object'
        || typeof updateInfo.fileName !== 'string' || typeof updateInfo.sha512 !== 'string') {
        throw new Error('update-info.json 缺少有效欄位');
    }

    const fileName = updateInfo.fileName;
    if (!fileName || path.win32.basename(fileName) !== fileName
        || path.win32.isAbsolute(fileName) || fileName.includes(':') || fileName.trim() !== fileName
        || fileName === '.' || fileName === '..') {
        throw new Error('update-info.json 的 fileName 不安全');
    }

    const updatePath = path.join(pendingDir, fileName);
    if (!fs.existsSync(updatePath) || !fs.lstatSync(updatePath).isFile()) {
        throw new Error('pending 更新檔不存在或不是一般檔案');
    }
    if (fileDigest(updatePath, 'sha512', 'base64') !== updateInfo.sha512) {
        throw new Error('pending 更新檔 SHA-512 不符');
    }
    const installedVersion = readWindowsExeFileVersion(path.join(installDir, 'Antigravity.exe'));
    const pendingVersion = readWindowsExeFileVersion(updatePath);
    return compareWindowsFileVersions(pendingVersion, installedVersion) > 0;
}

function checkWindowsUpdaterStatus(installDir) {
    if (process.platform !== 'win32') {
        console.error('[錯誤] Windows 官方更新檢查僅支援 Windows。');
        return 21;
    }

    try {
        if (hasValidWindowsPendingUpdate(installDir)) {
            console.warn('[安全中止] 偵測到 Antigravity 官方更新已下載並等待重新啟動。');
            return 20;
        }
    } catch (error) {
        console.error(`[錯誤] 無法確認 Antigravity 官方 pending 更新狀態：${error.message}`);
        return 21;
    }

    try {
        if (listWindowsAntigravityUpdaterProcesses(installDir).length > 0) {
            console.warn('[安全中止] 偵測到 Antigravity 官方更新程序正在執行。');
            return 20;
        }
        return 0;
    } catch (error) {
        console.error(`[錯誤] 無法檢查 Antigravity 官方更新程序：${error.message}`);
        return 21;
    }
}

function listMacAntigravityProcesses(appDir) {
    const appPaths = [appDir, fs.realpathSync(appDir)];
    const output = child_process.execFileSync('/bin/ps', ['-ww', '-axo', 'pid=,command='], { encoding: 'utf-8' });
    return output.split('\n').flatMap(line => {
        const match = line.match(/^\s*(\d+)\s+(.+)$/);
        if (!match) return [];
        const command = match[2];
        if (!appPaths.some(appPath => command.startsWith(`${appPath}/Contents/`))) return [];
        return [{ pid: Number(match[1]), command }];
    });
}

function listMacAntigravityUpdaterProcesses(installDir) {
    const selectedAppDir = path.resolve(installDir);
    let appDir = selectedAppDir;
    while (!appDir.endsWith('.app') && path.dirname(appDir) !== appDir) {
        appDir = path.dirname(appDir);
    }
    if (!appDir.endsWith('.app')) {
        throw new Error(`無法從所選路徑識別 Antigravity.app：${installDir}`);
    }

    const appPaths = [selectedAppDir, fs.realpathSync(selectedAppDir), appDir, fs.realpathSync(appDir)];
    const output = child_process.execFileSync('/bin/ps', ['-ww', '-axo', 'pid=,command='], { encoding: 'utf-8' });
    return output.split('\n').flatMap(line => {
        const match = line.match(/^\s*(\d+)\s+(.+)$/);
        if (!match) return [];
        const command = match[2];
        const hasUpdaterSignature = /(?:^|[\/\s])ShipIt(?:\s|$)/i.test(command)
            || /\bSquirrel\b.*\bUpdater\b/i.test(command);
        const belongsToAntigravity = command.includes('com.google.antigravity')
            || command.includes('Antigravity.app')
            || appPaths.some(appPath => command.includes(appPath));
        if (!hasUpdaterSignature || !belongsToAntigravity) return [];
        return [{ pid: Number(match[1]), command }];
    });
}

function resolveMacTargetAppDir(installDir) {
    let appDir = path.resolve(installDir);
    while (!appDir.endsWith('.app') && path.dirname(appDir) !== appDir) {
        appDir = path.dirname(appDir);
    }
    if (!appDir.endsWith('.app')) {
        throw new Error(`無法從所選路徑識別 Antigravity.app：${installDir}`);
    }
    return appDir;
}

function resolveMacConsoleUserHome() {
    const consoleUser = child_process.execFileSync('/usr/bin/stat', ['-f', '%Su', '/dev/console'], {
        encoding: 'utf-8'
    }).trim();
    if (!consoleUser || /^(?:root|loginwindow)$/i.test(consoleUser)
        || consoleUser === '.' || consoleUser === '..' || !/^[A-Za-z0-9._-]+$/.test(consoleUser)) {
        throw new Error(`無法可靠確認目前 macOS console user：${consoleUser || '(空值)'}`);
    }

    const userRecord = child_process.execFileSync('/usr/bin/dscacheutil', [
        '-q', 'user', '-a', 'name', consoleUser
    ], { encoding: 'utf-8' });
    const userNames = userRecord.split(/\r?\n/).flatMap(line => {
        const match = line.match(/^name:\s*(.+)$/);
        return match ? [match[1]] : [];
    });
    const homeLines = userRecord.split(/\r?\n/).flatMap(line => {
        const match = line.match(/^dir:\s*(.+)$/);
        return match ? [match[1]] : [];
    });
    if (userNames.length !== 1 || userNames[0] !== consoleUser || homeLines.length !== 1) {
        throw new Error(`無法可靠確認 console user ${consoleUser} 的 home`);
    }

    const home = homeLines[0];
    if (!home || home === '/' || home.includes('\0') || !path.isAbsolute(home)
        || path.resolve(home) !== home || !fs.statSync(home).isDirectory()) {
        throw new Error(`console user ${consoleUser} 的 home 無法可靠確認`);
    }
    fs.realpathSync(home);
    return home;
}

function isSafeMacPathName(value) {
    return typeof value === 'string' && value.length > 0 && value.trim() === value
        && value !== '.' && value !== '..' && !path.isAbsolute(value)
        && !/[\\/:\0]/.test(value) && path.basename(value) === value;
}

function readMacUpdaterCacheDirName(appDir) {
    const configPath = path.join(appDir, 'Contents', 'Resources', 'app-update.yml');
    const configStat = fs.lstatSync(configPath);
    if (!configStat.isFile()) {
        throw new Error(`app-update.yml 不是一般檔案：${configPath}`);
    }

    const lines = fs.readFileSync(configPath, 'utf-8').replace(/^\uFEFF/, '').split(/\r?\n/);
    const matches = lines.flatMap(line => {
        const match = line.match(/^updaterCacheDirName:\s*(.*?)\s*$/);
        return match ? [match[1]] : [];
    });
    if (matches.length !== 1 || !isSafeMacPathName(matches[0])) {
        throw new Error('app-update.yml 的 updaterCacheDirName 不是安全的單一路徑名稱');
    }
    return matches[0];
}

function lstatMacUpdaterPath(filePath) {
    try {
        return fs.lstatSync(filePath);
    } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
    }
}

function sha512FileBase64(filePath) {
    const flags = fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0);
    const fd = fs.openSync(filePath, flags);
    try {
        if (!fs.fstatSync(fd).isFile()) {
            throw new Error(`更新檔案不是一般檔案：${filePath}`);
        }
        const hash = crypto.createHash('sha512');
        const buffer = Buffer.allocUnsafe(1024 * 1024);
        let bytesRead;
        while ((bytesRead = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0) {
            hash.update(buffer.subarray(0, bytesRead));
        }
        return hash.digest('base64');
    } finally {
        fs.closeSync(fd);
    }
}

function parseMacPlist(plistData, sourceDescription) {
    const jsonData = child_process.execFileSync('/usr/bin/plutil', [
        '-convert', 'json', '-o', '-', '-'
    ], { input: plistData, maxBuffer: 10 * 1024 * 1024 });
    const plist = JSON.parse(jsonData.toString('utf-8'));
    if (!plist || typeof plist !== 'object' || Array.isArray(plist)) {
        throw new Error(`${sourceDescription} 無法解析為 plist object`);
    }
    return plist;
}

function readMacBundleInfo(plist, sourceDescription) {
    const keys = ['CFBundleIdentifier', 'CFBundleShortVersionString', 'CFBundleVersion'];
    for (const key of keys) {
        if (typeof plist[key] !== 'string' || plist[key].trim().length === 0) {
            throw new Error(`${sourceDescription} 缺少有效的 ${key}`);
        }
    }
    return {
        bundleId: plist.CFBundleIdentifier,
        shortVersion: plist.CFBundleShortVersionString,
        bundleVersion: plist.CFBundleVersion
    };
}

function compareNumericVersions(leftVersion, rightVersion) {
    const parseVersion = version => {
        if (typeof version !== 'string' || !/^\d+(?:\.\d+)*$/.test(version)) {
            throw new Error(`版本格式無效：${String(version)}`);
        }
        return version.split('.').map(part => BigInt(part));
    };

    const left = parseVersion(leftVersion);
    const right = parseVersion(rightVersion);
    const count = Math.max(left.length, right.length);
    for (let i = 0; i < count; i++) {
        const leftPart = left[i] ?? 0n;
        const rightPart = right[i] ?? 0n;
        if (leftPart < rightPart) return -1;
        if (leftPart > rightPart) return 1;
    }
    return 0;
}

function inspectMacPendingUpdate(installDir) {
    const appDir = resolveMacTargetAppDir(installDir);
    const consoleUserHome = resolveMacConsoleUserHome();
    const updaterCacheDirName = readMacUpdaterCacheDirName(appDir);
    const cacheDir = path.join(consoleUserHome, 'Library', 'Caches', updaterCacheDirName);
    const pendingDir = path.join(cacheDir, 'pending');
    const pendingStat = lstatMacUpdaterPath(pendingDir);
    if (!pendingStat) return null;
    if (!pendingStat.isDirectory()) {
        throw new Error(`updater pending 不是一般目錄：${pendingDir}`);
    }

    const metadataPath = path.join(pendingDir, 'update-info.json');
    const metadataStat = lstatMacUpdaterPath(metadataPath);
    if (!metadataStat || !metadataStat.isFile()) {
        throw new Error(`updater pending 缺少一般檔案 update-info.json：${metadataPath}`);
    }

    const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf-8'));
    if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)
        || typeof metadata.fileName !== 'string' || metadata.fileName.length === 0
        || typeof metadata.sha512 !== 'string' || metadata.sha512.length === 0) {
        throw new Error('update-info.json 必須是 object，且 fileName、sha512 必須是非空字串');
    }
    if (!isSafeMacPathName(metadata.fileName)) {
        throw new Error('update-info.json 的 fileName 不是安全 basename');
    }

    const updatePath = path.join(pendingDir, metadata.fileName);
    const updateStat = lstatMacUpdaterPath(updatePath);
    if (!updateStat || !updateStat.isFile()) {
        throw new Error(`metadata 指向的更新檔案不存在或不是一般檔案：${updatePath}`);
    }
    const actualSha512 = sha512FileBase64(updatePath);
    if (actualSha512 !== metadata.sha512) {
        throw new Error('pending 更新檔案的 SHA-512 不符');
    }

    const plistEntry = 'Antigravity.app/Contents/Info.plist';
    const zipListing = child_process.execFileSync('/usr/bin/unzip', ['-l', updatePath], {
        encoding: 'utf-8', maxBuffer: 16 * 1024 * 1024
    });
    const plistEntryCount = zipListing.split(/\r?\n/).filter(line => {
        const match = line.match(/^\s*\d+\s+\S+\s+\S+\s+(.*)$/);
        return match && match[1] === plistEntry;
    }).length;
    if (plistEntryCount !== 1) {
        throw new Error(`pending ZIP 必須恰好包含一份 ${plistEntry}，實際為 ${plistEntryCount}`);
    }

    const pendingPlistData = child_process.execFileSync('/usr/bin/unzip', [
        '-p', updatePath, plistEntry
    ], { maxBuffer: 10 * 1024 * 1024 });
    const installedPlistPath = path.join(appDir, 'Contents', 'Info.plist');
    if (!fs.lstatSync(installedPlistPath).isFile()) {
        throw new Error(`installed Info.plist 不是一般檔案：${installedPlistPath}`);
    }
    const installedInfo = readMacBundleInfo(
        parseMacPlist(fs.readFileSync(installedPlistPath), 'installed Info.plist'),
        'installed Info.plist'
    );
    const pendingInfo = readMacBundleInfo(
        parseMacPlist(pendingPlistData, 'pending Info.plist'),
        'pending Info.plist'
    );
    if (installedInfo.bundleId !== 'com.google.antigravity'
        || pendingInfo.bundleId !== installedInfo.bundleId) {
        throw new Error(`bundle ID 不符：installed=${installedInfo.bundleId}，pending=${pendingInfo.bundleId}`);
    }

    let comparison;
    try {
        comparison = compareNumericVersions(pendingInfo.shortVersion, installedInfo.shortVersion);
    } catch (error) {
        throw new Error(`無法比較版本：installed=${installedInfo.shortVersion} (${installedInfo.bundleVersion})，pending=${pendingInfo.shortVersion} (${pendingInfo.bundleVersion})；${error.message}`);
    }
    return { comparison, installedInfo, pendingInfo };
}

function checkMacUpdaterStatus(installDir) {
    if (process.platform !== 'darwin') {
        console.error('[錯誤] macOS 官方更新檢查僅支援 macOS。');
        return 21;
    }

    try {
        const pendingUpdate = inspectMacPendingUpdate(installDir);
        if (pendingUpdate && pendingUpdate.comparison > 0) {
            const { installedInfo, pendingInfo } = pendingUpdate;
            console.warn('[安全中止] 官方更新已下載並等待 Antigravity 退出安裝。');
            console.warn(`installed=${installedInfo.shortVersion} (${installedInfo.bundleVersion})，pending=${pendingInfo.shortVersion} (${pendingInfo.bundleVersion})`);
            return 20;
        }
        if (pendingUpdate) {
            const { installedInfo, pendingInfo } = pendingUpdate;
            console.log(`[更新檢查] pending=${pendingInfo.shortVersion} (${pendingInfo.bundleVersion}) 不高於 installed=${installedInfo.shortVersion} (${installedInfo.bundleVersion})，繼續檢查官方 updater 程序。`);
        }
        if (listMacAntigravityUpdaterProcesses(installDir).length > 0) {
            console.warn('[安全中止] 偵測到 Antigravity 官方更新程序正在執行。');
            return 20;
        }
        return 0;
    } catch (error) {
        console.error(`[錯誤] 無法可靠確認 Antigravity 官方更新狀態：${error.message}`);
        return 21;
    }
}

async function stopMacAntigravityProcesses(installDir) {
    let appDir = path.resolve(installDir);
    while (!appDir.endsWith('.app') && path.dirname(appDir) !== appDir) {
        appDir = path.dirname(appDir);
    }
    if (!appDir.endsWith('.app')) {
        console.error(`[錯誤] 無法從所選路徑識別 Antigravity.app：${installDir}。未修改 app.asar。`);
        return false;
    }

    const originalTitle = process.title;
    try {
        // --install-dir 可能含 Antigravity，避免 pkill 匹配到本引擎。
        process.title = PROJECT_ID;
        // 保留 v1.0.14 的兩次停止與等待時序。
        try {
            child_process.execSync('pkill -f Antigravity > /dev/null 2>&1');
        } catch (e) {}
        await new Promise(resolve => setTimeout(resolve, 2000));
        closeAntigravityProcesses();

        const remaining = listMacAntigravityProcesses(appDir);
        if (remaining.length === 0) return true;

        console.warn(`[停止] 所選安裝實例仍有 ${remaining.length} 個程序，正在停止其 PID...`);
        for (const { pid, command } of remaining) {
            try {
                if (!listMacAntigravityProcesses(appDir).some(item => item.pid === pid && item.command === command)) continue;
                process.kill(pid, 'SIGKILL');
            } catch (e) {
                if (e.code !== 'ESRCH') console.error(`[停止] 無法停止 PID ${pid}：${e.message}`);
            }
        }
        await new Promise(resolve => setTimeout(resolve, 500));
        const survivors = listMacAntigravityProcesses(appDir);
        if (survivors.length === 0) return true;

        console.error(`[錯誤] Antigravity 未完整退出（PID：${survivors.map(item => item.pid).join(', ')}）。請關閉所選安裝實例的主程序與背景程序後重試；未修改 app.asar。`);
        return false;
    } catch (e) {
        console.error(`[錯誤] 無法確認 Antigravity 是否完整退出：${e.message}。未修改 app.asar。`);
        return false;
    } finally {
        process.title = originalTitle;
    }
}

async function confirmAntigravityExited(restore, installDir) {
    const reader = readline.createInterface({ input: process.stdin, output: process.stdout });
    const answers = reader[Symbol.asyncIterator]();
    const ask = async (message, choices) => {
        while (true) {
            process.stdout.write(message);
            const answer = await answers.next();
            if (answer.done) return null;
            const choice = answer.value.trim();
            if (choices.includes(choice)) return choice;
            console.log(`[提示] 請輸入 ${choices.join(' 或 ')}。`);
        }
    };

    try {
        console.log('[確認] 執行後會強制退出 Antigravity 應用程式及其背景程序，未儲存的工作可能遺失。請先儲存目前工作。');
        const ready = await ask('1. 確認執行／2. 取消：', ['1', '2']);
        if (ready !== '1') return 'cancelled';

        if (process.platform === 'darwin') {
            if (checkMacUpdaterStatus(installDir) !== 0) {
                console.warn('為避免更新途中被強制停止而造成應用程式損毀，本次作業未停止任何程序，也未修改 app.asar。');
                console.warn('請等待官方更新完成，重新開啟 Antigravity 確認版本後，關閉程式並再次執行本工具。');
                return 'failed';
            }
            return await stopMacAntigravityProcesses(installDir) ? 'ready' : 'failed';
        }
        if (process.platform === 'win32') {
            if (checkWindowsUpdaterStatus(installDir) !== 0) {
                console.warn('為避免更新途中被強制停止而造成應用程式損毀，本次作業未停止任何程序，也未修改 app.asar。');
                console.warn('請等待官方更新完成，重新開啟 Antigravity 確認版本後，關閉程式並再次執行本工具。');
                return 'failed';
            }
        }
        closeAntigravityProcesses();
        if (process.platform === 'win32') {
            try {
                for (let attempt = 0; attempt < 3; attempt++) {
                    if (countWindowsAntigravityProcesses() === 0) return 'ready';
                    if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 500));
                }
                console.error('[錯誤] Antigravity.exe 仍在執行。請完整關閉後重試；未修改 app.asar。');
                return 'failed';
            } catch (e) {
                console.error(`[錯誤] 無法確認 Antigravity.exe 是否完整退出：${e.message}。未修改 app.asar。`);
                return 'failed';
            }
        }
        return 'ready';
    } finally {
        reader.close();
    }
}

function detectInstallationDir(manualDir) {
    if (manualDir) {
        if (fs.existsSync(manualDir)) {
            return path.resolve(manualDir);
        }

        console.error(`[錯誤] 指定的安裝路徑不存在：${manualDir}`);
        process.exit(1);
    }

    const candidates = [];

    if (process.platform === 'win32') {
        const localAppdata = process.env.LOCALAPPDATA;
        if (localAppdata) {
            candidates.push(path.join(localAppdata, 'Programs', 'antigravity'));
        }

        candidates.push('D:\\Antigravity');
        candidates.push('C:\\Program Files\\Antigravity');
    } else if (process.platform === 'darwin') {
        candidates.push('/Applications/Antigravity.app');
        candidates.push(path.join(process.env.HOME || '', 'Applications', 'Antigravity.app'));
    }

    for (const candidate of candidates) {
        if (fs.existsSync(candidate)) {
            console.log(`[偵測] 找到 Antigravity 安裝目錄：${candidate}`);
            return path.resolve(candidate);
        }
    }

    console.error('[錯誤] 找不到 Antigravity 安裝目錄。請使用 --install-dir 指定路徑。');
    process.exit(1);
}

function runCommandSync(cmd) {
    try {
        const out = child_process.execSync(cmd, { encoding: 'utf-8', stdio: 'pipe' });
        return { success: true, stdout: out, stderr: '' };
    } catch (e) {
        return { success: false, stdout: e.stdout || '', stderr: e.stderr || e.message };
    }
}

function createMenuTranslationPatch() {
    return `
    /* --- MENU TRANSLATION START --- */
    const translations = {
        'File': '檔案',
        'Edit': '編輯',
        'View': '檢視',
        'Window': '視窗',
        'Help': '說明',
        'New Window': '新增視窗',
        'Create Project': '建立專案',
        'Command Palette': '命令選擇區',
        'Docs': '使用說明',
        'Check for Updates': '檢查更新',
        'Toggle Developer Tools': '切換開發者工具',
        'Undo': '復原',
        'Redo': '重做',
        'Cut': '剪下',
        'Copy': '複製',
        'Paste': '貼上',
        'Select All': '全選',
        'Minimize': '最小化',
        'Maximize': '最大化',
        'Close': '關閉',
        'Zoom': '縮放',
        'Reset Zoom': '重設縮放',
        'Zoom In': '放大',
        'Zoom Out': '縮小',
        'Toggle Full Screen': '切換全螢幕',
        'Bring All to Front': '將所有視窗移至最前',
        'Reload': '重新載入',
        'Force Reload': '強制重新載入',
        'Actual Size': '實際大小',
        'Paste and Match Style': '貼上並符合樣式',
        'Delete': '刪除',
        'Substitutions': '替換',
        'Show Substitutions': '顯示替換',
        'Smart Quotes': '智慧引號',
        'Smart Dashes': '智慧破折號',
        'Text Replacement': '文字替換',
        'Speech': '語音',
        'Start Speaking': '開始朗讀',
        'Stop Speaking': '停止朗讀',
        'Close Window': '關閉視窗'
    };

    function translateMenu(items) {
        for (const item of items) {
            const label = item.label || '';
            let cleanLabel = label;
            let mnemonic = '';

            const match = label.match(/&([a-zA-Z])/);
            if (match) {
                mnemonic = '(&' + match[1] + ')';
                cleanLabel = label.replace('&', '');
            }

            if (translations[cleanLabel]) {
                item.label = translations[cleanLabel] + mnemonic;
            } else if (translations[label]) {
                item.label = translations[label];
            }

            if (item.submenu && item.submenu.items) {
                translateMenu(item.submenu.items);
            }
        }
    }

    translateMenu(menu.items);
    /* --- MENU TRANSLATION END --- */
    `;
}

function createTrayCreatePatch() {
    return `function createTray(actions) {
    /* --- TRAY TRANSLATION START --- */
    const translations = {
        'No agents running': '目前沒有執行中的 Agent',
        'Open Antigravity': '開啟 Antigravity',
        'Quit': '結束'
    };

    for (const item of actions) {
        if (translations[item.label]) {
            item.label = translations[item.label];
        }
    }
    /* --- TRAY TRANSLATION END --- */`;
}

function verifyAsar(asarPath, localized) {
    const asar = require('@electron/asar');
    const stat = fs.statSync(asarPath);
    if (!stat.isFile() || stat.size === 0) throw new Error(`ASAR 檔案為空或不是檔案：${asarPath}`);
    asar.uncache(asarPath);
    const rawHeader = asar.getRawHeader(asarPath);
    const dataSize = stat.size - 8 - rawHeader.headerSize;
    if (dataSize < 0) throw new Error(`ASAR 封存標頭不完整：${asarPath}`);
    const verifyEntries = entries => {
        for (const entry of Object.values(entries)) {
            if (entry.files) {
                verifyEntries(entry.files);
            } else if (!entry.unpacked && !entry.link && entry.size > 0) {
                const offset = Number(entry.offset);
                if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(entry.size)
                    || offset + entry.size > dataSize) {
                    throw new Error(`ASAR 封存內容不完整：${asarPath}`);
                }
            }
        }
    };
    verifyEntries(rawHeader.header.files);
    asar.listPackage(asarPath);
    const preload = asar.extractFile(asarPath, 'dist/preload.js').toString('utf-8');
    if (!preload) throw new Error(`ASAR 中的 preload.js 為空：${asarPath}`);
    const hasTranslation = preload.includes(SIGNATURE_START) && preload.includes(SIGNATURE_END);
    if (localized !== null && hasTranslation !== localized) {
        throw new Error(`ASAR 的 preload 翻譯注入狀態不符：${asarPath}`);
    }
}

function fileDigest(filePath, algorithm = 'sha256', encoding = 'hex') {
    const hash = crypto.createHash(algorithm);
    const fd = fs.openSync(filePath, 'r');
    const buffer = Buffer.alloc(1024 * 1024);
    try {
        let count;
        while ((count = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0) {
            hash.update(buffer.subarray(0, count));
        }
    } finally {
        fs.closeSync(fd);
    }
    return hash.digest(encoding);
}

function verifySameFile(source, copy) {
    if (fs.statSync(source).size !== fs.statSync(copy).size || fileDigest(source) !== fileDigest(copy)) {
        throw new Error(`檔案複製後內容不一致：${copy}`);
    }
}

function ensureOfficialBackup(asarPath, bakPath, stagedPath) {
    if (fs.existsSync(bakPath)) {
        verifyAsar(bakPath, false);
        console.log('[備份] 已存在 app.asar.bak，本次沿用既有備份。');
        return;
    }

    verifyAsar(asarPath, false);
    console.log('[備份] 正在建立官方 app.asar 備份...');
    try {
        try {
            fs.copyFileSync(asarPath, stagedPath, fs.constants.COPYFILE_EXCL);
        } catch (copyErr) {
            if ((copyErr.code !== 'EPERM' && copyErr.code !== 'EACCES') || process.platform === 'win32') throw copyErr;
            const cpResult = runCommandSync(`/bin/cp -p "${asarPath}" "${stagedPath}"`);
            if (!cpResult.success) throw new Error(`備份複製失敗：${cpResult.stderr}`);
        }
        verifyAsar(stagedPath, false);
        verifySameFile(asarPath, stagedPath);
        // 同目錄硬連結只在完整驗證後建立，且不會覆寫既有官方備份。
        fs.linkSync(stagedPath, bakPath);
        try {
            verifyAsar(bakPath, false);
        } catch (error) {
            fs.unlinkSync(bakPath);
            throw error;
        }
        console.log('[備份] 備份完成。');
    } finally {
        if (fs.existsSync(stagedPath)) fs.unlinkSync(stagedPath);
    }
}

function reportRecoveryFiles(asarPath, bakPath, candidatePath, rollbackPath) {
    for (const filePath of [asarPath, bakPath, candidatePath, rollbackPath]) {
        if (fs.existsSync(filePath)) console.error(`[回復] 保留檔案：${filePath}`);
    }
}

function replaceAsar(asarPath, bakPath, candidatePath, rollbackPath, verifyInstalled) {
    const hadOriginal = fs.existsSync(asarPath);
    const originalDigest = hadOriginal ? fileDigest(asarPath) : null;
    let candidateInstalled = false;
    try {
        if (process.platform === 'win32') {
            // Windows 不保證 rename 可覆蓋現有檔案，先移走原檔再放入候選檔。
            if (hadOriginal) fs.renameSync(asarPath, rollbackPath);
            fs.renameSync(candidatePath, asarPath);
        } else {
            // macOS 以同目錄 rename 替換，先保留已核對內容的回復副本。
            if (hadOriginal) {
                fs.copyFileSync(asarPath, rollbackPath, fs.constants.COPYFILE_EXCL);
                verifySameFile(asarPath, rollbackPath);
            }
            fs.renameSync(candidatePath, asarPath);
        }
        candidateInstalled = true;
        verifyInstalled(asarPath);
        if (hadOriginal && fs.existsSync(rollbackPath)) {
            try { fs.unlinkSync(rollbackPath); }
            catch (error) { console.warn(`[警告] 無法清除回復副本：${rollbackPath} (${error.message})`); }
        }
        return { success: true, recovered: true };
    } catch (error) {
        console.error(`[錯誤] 替換或替換後驗證失敗：${error.message}`);
        if (candidateInstalled && fs.existsSync(asarPath) && !fs.existsSync(candidatePath)) {
            try {
                fs.renameSync(asarPath, candidatePath);
            } catch (moveError) {
                try {
                    fs.copyFileSync(asarPath, candidatePath, fs.constants.COPYFILE_EXCL);
                } catch (copyError) {
                    console.error(`[回復] 無法保留候選檔：${copyError.message}`);
                }
            }
        }

        let recovered = !hadOriginal && !fs.existsSync(asarPath);
        if (hadOriginal && fs.existsSync(asarPath)) {
            try { recovered = fileDigest(asarPath) === originalDigest; }
            catch (verifyError) { console.error(`[回復] 原檔驗證失敗：${verifyError.message}`); }
        }
        if (hadOriginal && !recovered && fs.existsSync(rollbackPath)) {
            try {
                if (process.platform === 'win32' && fs.existsSync(asarPath)) fs.unlinkSync(asarPath);
                fs.renameSync(rollbackPath, asarPath);
            } catch (renameError) {
                try {
                    fs.copyFileSync(rollbackPath, asarPath);
                } catch (copyError) {
                    console.error(`[回復] 回復複製失敗：${copyError.message}`);
                }
            }
            try {
                recovered = fs.existsSync(asarPath) && fileDigest(asarPath) === originalDigest;
            } catch (verifyError) {
                console.error(`[回復] 回復驗證失敗：${verifyError.message}`);
            }
        }

        if (recovered) {
            console.error('[回復] 已回復替換前的 app.asar。');
        } else {
            console.error('[錯誤] 無法回復替換前的 app.asar，請保留以下檔案以供手動處理：');
            reportRecoveryFiles(asarPath, bakPath, candidatePath, rollbackPath);
        }
        return { success: false, recovered };
    }
}

function install20(resourcesDir) {
    const asarPath = path.join(resourcesDir, 'app.asar');
    const bakPath = path.join(resourcesDir, 'app.asar.bak');

    if (!fs.existsSync(asarPath)) {
        console.error(`[錯誤] 在 resources 目錄中找不到 app.asar：${resourcesDir}`);
        return false;
    }

    if (process.platform !== 'darwin' && !checkEnvironment()) {
        return false;
    }

    let transactionDir;
    let preserveTransaction = false;
    try {
        transactionDir = fs.mkdtempSync(path.join(resourcesDir, '.app-asar-'));
        const candidatePath = path.join(transactionDir, 'candidate.asar');
        const rollbackPath = path.join(transactionDir, 'rollback.asar');
        ensureOfficialBackup(asarPath, bakPath, path.join(transactionDir, 'backup.asar'));

    const tempDir = path.join(transactionDir, 'unpacked');

    console.log('[展開] 正在展開 app.asar...');
    const extractRes = runAsarCommand('extract', [asarPath, tempDir]);
    if (!extractRes.success || !fs.existsSync(tempDir)) {
        console.error('[錯誤] 展開失敗，請確認已執行 npm install 並確認 Node.js 可正常使用。');
        console.error(`詳情：${extractRes.stderr}\n${extractRes.stdout}`);
        return false;
    }

    const preloadPath = path.join(tempDir, 'dist', 'preload.js');
    if (!fs.existsSync(preloadPath)) {
        console.error(`[錯誤] 展開後找不到 preload.js：${preloadPath}`);
        fs.rmSync(tempDir, { recursive: true, force: true });
        return false;
    }

    console.log('[修改] 正在注入繁體中文台灣用語字典...');
    const preloadContent = fs.readFileSync(preloadPath, 'utf-8');
    const cleanedPreload = cleanJsContent(preloadContent);
    const translationJs = generateJs();
    fs.writeFileSync(preloadPath, cleanedPreload + '\n' + translationJs, 'utf-8');

    const menuPath = path.join(tempDir, 'dist', 'menu.js');
    if (fs.existsSync(menuPath)) {
        const menuContent = fs.readFileSync(menuPath, 'utf-8');
        const menuCleaned = cleanMenuJsContent(menuContent);
        const menuTranslationJs = createMenuTranslationPatch();

        const targetStr = 'electron_1.Menu.setApplicationMenu(menu);';
        const idx = menuCleaned.indexOf(targetStr);

        if (idx !== -1) {
            const patchedMenuContent = menuCleaned.substring(0, idx) + menuTranslationJs + '\n    ' + menuCleaned.substring(idx);
            fs.writeFileSync(menuPath, patchedMenuContent, 'utf-8');
        } else {
            console.warn('[警告] 找不到 menu.js 插入點，略過系統選單文字注入。');
        }
    }

    const trayPath = path.join(tempDir, 'dist', 'tray.js');
    if (fs.existsSync(trayPath)) {
        const trayContent = fs.readFileSync(trayPath, 'utf-8');
        const trayCleaned = cleanTrayJsContent(trayContent);

        const targetCreate = 'function createTray(actions) {';
        const replacementCreate = createTrayCreatePatch();

        let trayPatched = trayCleaned.replace(targetCreate, replacementCreate);

        const countRegex = /countItem\.label\s*=\s*\([\s\S]*?' running';/g;
        const replacementCount = "countItem.label = count > 0 ? `${count} 個 Agent 執行中` : '目前沒有執行中的 Agent';";
        trayPatched = trayPatched.replace(countRegex, replacementCount);

        fs.writeFileSync(trayPath, trayPatched, 'utf-8');
    }

    const loadingPath = path.join(tempDir, 'dist', 'loadingOverlay.js');
    if (fs.existsSync(loadingPath)) {
        let loadingContent = fs.readFileSync(loadingPath, 'utf-8');

        const targetText = '<div class="text">Loading Antigravity</div>';
        const replacementText = '<div class="text">正在啟動 Antigravity...</div>';
        loadingContent = loadingContent.replace(targetText, replacementText);

        fs.writeFileSync(loadingPath, loadingContent, 'utf-8');
    }

    console.log('[打包] 正在重新打包 app.asar...');
    const packRes = runAsarCommand('pack', [tempDir, candidatePath]);
    fs.rmSync(tempDir, { recursive: true, force: true });

    if (!packRes.success) {
        console.error('[錯誤] 打包失敗。');
        console.error(`詳情：${packRes.stderr}\n${packRes.stdout}`);
        return false;
    }

    verifyAsar(candidatePath, true);
    const replacement = replaceAsar(asarPath, bakPath, candidatePath, rollbackPath,
        installedPath => verifyAsar(installedPath, true));
    if (!replacement.success) {
        preserveTransaction = !replacement.recovered;
        return false;
    }

    console.log(`[完成] ${PROJECT_NAME} 已套用完成。`);
    return true;
    } catch (error) {
        console.error(`[錯誤] 安裝 app.asar 失敗：${error.message}`);
        return false;
    } finally {
        if (transactionDir && !preserveTransaction) {
            try { fs.rmSync(transactionDir, { recursive: true, force: true }); }
            catch (error) { console.warn(`[警告] 無法清除暫存目錄：${transactionDir} (${error.message})`); }
        }
    }
}

function restore20(resourcesDir) {
    const asarPath = path.join(resourcesDir, 'app.asar');
    const bakPath = path.join(resourcesDir, 'app.asar.bak');

    if (!fs.existsSync(bakPath)) {
        console.log('[提示] 找不到 app.asar.bak，可能尚未套用過本工具，或備份已被移除。');
        return false;
    }

    let transactionDir;
    let preserveTransaction = false;
    try {
        verifyAsar(bakPath, false);
        transactionDir = fs.mkdtempSync(path.join(resourcesDir, '.app-asar-'));
        const candidatePath = path.join(transactionDir, 'candidate.asar');
        const rollbackPath = path.join(transactionDir, 'rollback.asar');
        console.log('[還原] 正在還原官方 app.asar...');
        fs.copyFileSync(bakPath, candidatePath, fs.constants.COPYFILE_EXCL);
        verifyAsar(candidatePath, false);
        verifySameFile(bakPath, candidatePath);
        const replacement = replaceAsar(asarPath, bakPath, candidatePath, rollbackPath,
            installedPath => { verifyAsar(installedPath, false); verifySameFile(bakPath, installedPath); });
        if (!replacement.success) {
            preserveTransaction = !replacement.recovered;
            return false;
        }
        try { fs.unlinkSync(bakPath); }
        catch (error) { console.warn(`[警告] 無法移除官方備份：${bakPath} (${error.message})`); }
        console.log('[完成] 官方 app.asar 已還原。');
        return true;
    } catch (error) {
        console.error(`[錯誤] 還原 app.asar 失敗：${error.message}`);
        return false;
    } finally {
        if (transactionDir && !preserveTransaction) {
            try { fs.rmSync(transactionDir, { recursive: true, force: true }); }
            catch (error) { console.warn(`[警告] 無法清除暫存目錄：${transactionDir} (${error.message})`); }
        }
    }
}

function locateResourcesDir(installDir) {
    const candidates = [
        path.join(installDir, 'resources'),
        path.join(installDir, 'Contents', 'Resources'),
        installDir
    ];

    for (const candidate of candidates) {
        if (fs.existsSync(path.join(candidate, 'app.asar'))) {
            return candidate;
        }
    }

    const normalized = installDir.replace(/\\/g, '/').replace(/\/$/, '');
    if (normalized.endsWith('/resources') && fs.existsSync(installDir)) {
        return installDir;
    }

    return path.join(installDir, 'resources');
}

function printVersion() {
    console.log(`${PROJECT_NAME}`);
    console.log(`Project ID: ${PROJECT_ID}`);
    console.log(`Engine version: ${ENGINE_VERSION}`);
    console.log(`Signature: ${SIGNATURE}`);
}

async function main() {
    let restore = false;
    let manualDir = '';

    const args = process.argv.slice(2);

    for (let i = 0; i < args.length; i++) {
        if (args[i] === '--huifu' || args[i] === '--restore') {
            restore = true;
        } else if (args[i] === '--install-dir') {
            manualDir = args[i + 1] || '';
            i++;
        } else if (args[i] === '--version' || args[i] === '-v') {
            printVersion();
            return;
        }
    }

    const installDir = detectInstallationDir(manualDir);
    const resourcesDir = locateResourcesDir(installDir);

    if (!fs.existsSync(resourcesDir)) {
        console.error(`[錯誤] 無法定位有效的 resources 目錄：${resourcesDir}`);
        process.exit(1);
    }

    const asarPath = path.join(resourcesDir, 'app.asar');
    const bakPath = path.join(resourcesDir, 'app.asar.bak');

    if (!fs.existsSync(asarPath) && !(restore && fs.existsSync(bakPath))) {
        console.error('[錯誤] 找不到 app.asar。本工具僅支援 Antigravity 2.0。');
        process.exit(1);
    }

    if (process.platform === 'darwin') {
        if (restore && !fs.existsSync(bakPath)) {
            console.log('[提示] 找不到 app.asar.bak，可能尚未套用過本工具，或備份已被移除。');
            process.exitCode = 1;
            return;
        }
        if (!restore && !checkEnvironment()) {
            process.exitCode = 1;
            return;
        }
    }

    const confirmation = await confirmAntigravityExited(restore, installDir);
    if (confirmation !== 'ready') {
        if (confirmation === 'cancelled') {
            console.log(`[已取消] 本次${restore ? '還原' : '安裝'}未修改 app.asar。`);
            process.exitCode = 2;
        } else {
            process.exitCode = 1;
        }
        return;
    }

    let result;
    if (restore) {
        console.log(`====== 正在還原 ${PROJECT_NAME} ======`);
        result = restore20(resourcesDir);
    } else {
        console.log(`====== 正在套用 ${PROJECT_NAME} ======`);
        result = install20(resourcesDir);
    }

    if (result === false) {
        process.exitCode = 1;
    }
}

main().catch(error => {
    console.error(`[錯誤] 作業失敗：${error.message}`);
    process.exitCode = 1;
});
