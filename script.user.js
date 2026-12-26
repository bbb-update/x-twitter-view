// ==UserScript==
// @name         X - Default All + Legacy Media
// @namespace    x-profile-media-control.pub
// @version      4.1.5
// @author       bbb
// @description  Default profile to All, restore legacy mixed Media, add Media/Likes shortcut buttons, SPA navigation
// @match        https://x.com/*
// @match        https://twitter.com/*
// @run-at       document-start
// @grant        unsafeWindow
// @grant        GM_getValue
// @grant        GM_setValue
// @updateURL    https://raw.githubusercontent.com/bbb-update/x-twitter-view/main/script.user.js
// @downloadURL  https://raw.githubusercontent.com/bbb-update/x-twitter-view/main/script.user.js
// ==/UserScript==

(function () {
    'use strict';

    // ============================================================
    // ★ USER SETTINGS ★
    //
    // 以下の値は初回インストール時のデフォルト設定です。
    // 設定ボタンから一度保存すると、保存された設定が優先されます。
    //
    // The values below are the defaults used on first install.
    // Once saved from the Settings button, the saved settings take priority.
    // ============================================================

    // プロフの基本タブを「すべて」に / Set default profile tab to “All”
    const DEFAULT_OPEN_PROFILE_FROM_ALL = 'O';

    // メディアの基本タブを「写真」に / Set default media tab to “Photos”
    const DEFAULT_OPEN_MEDIA_FROM_PHOTO = 'X';

    // 動画タブをグリッド表示 / Show Videos tab as a grid
    const DEFAULT_VIDEO_TAB_GRID = 'X';

    // ライブ配信タブを非表示 / Hide Live tab from media navigation
    const DEFAULT_HIDE_LIVE_STREAMS = 'X';

    // 写真・動画の個別ボタンを表示 / Show Photos・Videos buttons
    const DEFAULT_SHOW_MEDIA_BUTTONS = 'O';

    // いいね欄への移動ボタンを表示 / Show Likes navigation button
    const DEFAULT_SHOW_LIKES_BUTTON = 'O';

    // ============================================================

    // 「すべて」で他者宛の返信を隠す / Hide replies to others in “All”
    const DEFAULT_HIDE_OTHER_MENTIONS_IN_ALL = 'O';

    // フォロー中の人宛の返信も隠す / Hide replies to followed users
    const DEFAULT_HIDE_FOLLOWED_MENTIONS_IN_ALL = 'X';

    // 返信を隠したポストに目印 / Mark posts with hidden replies
    const DEFAULT_SHOW_HIDDEN_REPLY_MARKER = 'O';

    // ホームで未フォロー宛の返信を隠す / Hide replies to non-follows in Home
    const DEFAULT_HIDE_UNFOLLOWED_MENTIONS_IN_HOME = 'X';

    // ============================================================

    // DM・フォローボタンの位置を変更 / Reposition DM & Follow buttons
    const DEFAULT_MOVE_PROFILE_ACTIONS = 'O';

    // ポスト内のメディアをグリッドに / Show post media in a grid
    const DEFAULT_REVERT_MEDIA_CAROUSEL = 'X';

    // リポスト（リツイート）時刻表示 / Show repost (retweet) Timestamp
    const DEFAULT_SHOW_REPOST_TIMESTAMP = 'X';

    // 表示言語 / Language
    const DEFAULT_MEDIA_BUTTON_LANGUAGE = 'J';

    // ============================================================
    // ボタンのポイントカラー / Button accent color
    //
    // 1 = Blue   #1d9bf0
    // 2 = Yellow #ffd400
    // 3 = Pink   #f91880
    // 4 = Purple #7856ff
    // 5 = Orange #ff7a00
    // 6 = Green  #00ba7c
    //
    const DEFAULT_BUTTON_COLOR_THEME = 1;
    //
    // ============================================================


    function resolveModernXRouter(force=false) {
        if (!force&&modernRelayRuntime?.router?.navigate) return modernRelayRuntime.router;
        function candidate(value) {
            for (const item of [value,value?.router,value?.value,value?.context?.router]) {
                if (typeof item?.navigate==='function' && typeof item?.buildLocation==='function' && item.options && (item.state || item.latestLocation)) return item;
            }
            return null;
        }
        const roots=[document.querySelector('main'),document.querySelector('nav'),document.body,...document.querySelectorAll('main [role="tablist"], main article')].filter(Boolean).slice(0,8);
        for (const element of roots) {
            const router=modernXProps(element,(props,fiber)=>{
                let result=candidate(props.router)||candidate(props.value);
                for(let context=fiber.dependencies?.firstContext,j=0;!result&&context&&j<30;context=context.next,j++) result=candidate(context.memoizedValue);
                return result;
            },160);
            if(router){if(modernRelayRuntime)modernRelayRuntime.router=router;return router;}
        }
        return null;
    }

    function nativeProfileAllTimelineMatches(timeline, profile) {
        return Boolean(profile && (timeline === 'urt:profile-all:' + profile || timeline === 'urt:profile-all:' + profile + '.popular'));
    }
    function nativeReplyRootMatches(cell, prefix, name='') {
        const root=cell.closest('[data-cpft-timeline]');
        return Boolean(root && (name ? (prefix === 'urt:profile-all:' ? nativeProfileAllTimelineMatches(root.getAttribute('data-cpft-timeline').toLowerCase(), name) : root.getAttribute('data-cpft-timeline').toLowerCase()===prefix+name) : root.getAttribute('data-cpft-timeline').toLowerCase().startsWith(prefix)));
    }
    function nativeReplyMutationRelevant(record) {
        const target=record.target.nodeType===1 ? record.target : record.target.parentElement;
        if (target?.closest('.x-unified-media-panel,.x-tweet-direct-buttons,.x-native-hidden-reply-marker,[data-x-native-all-thread-line],[data-x-native-short-reply],[data-x-twemoji-mirror]')) return false;
        if (record.type==='childList' && [...record.addedNodes].some(node=>node.nodeType===1&&node.matches('[role="menu"]'))) return true;
        if (!target?.closest('main')) return record.type === 'childList' &&
            [...record.addedNodes].some(node => node.nodeType === 1 && (node.matches('main') || node.querySelector('main')));
        if (record.type==='characterData') return Boolean(target.closest('article'));
        if (record.type==='attributes') {
            if (record.attributeName!=='class') return Boolean(target.closest('[data-navigation-stop],li[data-index],[data-cpft-timeline]'));
            if (!target.matches('[data-navigation-stop],article,[data-cpft-timeline]')) return false;
            const oldClasses=new Set((record.oldValue||'').split(/\s+/));
            if (['x-native-all-reply-hidden','x-native-home-reply-hidden'].some(name=>oldClasses.has(name)&&!target.classList.contains(name))) return true;
            const nativeClasses=value=>(value||'').split(/\s+/).filter(name=>name&&!name.startsWith('x-')).sort().join(' ');
            return nativeClasses(record.oldValue)!==nativeClasses(target.getAttribute('class'));
        }
        return [...record.addedNodes,...record.removedNodes].some(node=>node.nodeType===3 ? Boolean(node.textContent.trim()) : node.nodeType===1&&!node.matches('style,.x-tweet-direct-buttons,.x-quote-count-after-retweet,.x-reaction-tab-count,.x-compact-message-symbol,.x-unified-media-panel,.x-native-hidden-reply-marker,[data-x-native-all-thread-line],[data-x-native-short-reply]'));
    }
    const nativeHomeHidden=new Set();
    let nativeHomeFollowSource=null,nativeHomeFollowAt=0;
    function indexNativeHomeRelationships() {
        const source=modernXSource();if (!source?.getRecordIDs || (nativeHomeFollowSource===source && Date.now()-nativeHomeFollowAt<3000)) return;
        nativeHomeFollowSource=source;nativeHomeFollowAt=Date.now();
        const pointer=value=>value?.__ref ? source.get(value.__ref) : value;
        for (const id of source.getRecordIDs()) {
            const user=source.get(id);if (user?.__typename!=='User') continue;
            const core=pointer(user.core) || pointer(user.legacy),relationship=pointer(user.relationship_perspectives);
            if (core?.screen_name && typeof relationship?.following==='boolean') followingByUsername.set(core.screen_name.toLowerCase(),relationship.following);
        }
    }
    function refreshNativeHomeReplies() {
        if (!isNewXUi()) return;
        const active=/^\/home\/?$/.test(modernXBackgroundLocation().pathname) && isEnabled(userSettings.hideUnfollowedMentionsInHome),desired=new Set();
        if (active) {
            const viewer=(modernXViewerHandle() || getAuthenticatedUsername()).toLowerCase();
            if (viewer) {
                loadFollowingCache(viewer);indexNativeHomeRelationships();
                for (const root of document.querySelectorAll('[data-cpft-timeline^="urt:home:"]')) for (const row of root.querySelectorAll('ul > li[data-index]')) {
                    const tweets=[...row.querySelectorAll('article')].filter(node=>!node.closest('[data-slot="embedded-tweet-frame"]')).map(nativeProfileTweetInfo).filter(Boolean);
                    let hide=false,external='';
                    for (let index=0;index<tweets.length;index++) {
                        const tweet=tweets[index],previous=tweets[index-1];if (tweet.repost) continue;
                        let target=tweet.target;
                        if (!target && previous && previous.author!==tweet.author) target=previous.author;
                        if (target && target!==tweet.author && target!==viewer) external=target;
                        if ((!target || target===tweet.author) && external) target=external;
                        if (!target || target===viewer || target===tweet.author) continue;
                        const following=followingByUsername.get(target);
                        if (following===false) {hide=true;break;}
                        if (following===undefined) {
                            const link=[...row.querySelectorAll('a[href]')].find(node=>{try {return new URL(node.getAttribute('href'),location.href).pathname.toLowerCase()==='/'+target;} catch (_) {return false;}});
                            if (typeof requestFollowLookup==='function') requestFollowLookup(target,link);
                        }
                    }
                    if (hide) for (const child of row.children) desired.add(child);
                }
            }
        }
        for (const cell of nativeHomeHidden) if (!cell.isConnected || !desired.has(cell) && (active || !isEnabled(userSettings.hideUnfollowedMentionsInHome) || !nativeReplyRootMatches(cell,'urt:home:'))) {cell.classList.remove('x-native-home-reply-hidden');nativeHomeHidden.delete(cell);}
        for (const cell of desired) {if (!cell.classList.contains('x-native-home-reply-hidden')) cell.classList.add('x-native-home-reply-hidden');nativeHomeHidden.add(cell);}
        if (!document.getElementById('x-native-home-reply-style')) {const style=document.createElement('style');style.id='x-native-home-reply-style';style.textContent='.x-native-home-reply-hidden{display:none!important}';(document.head || document.documentElement).appendChild(style);}
        for (const root of document.querySelectorAll('[data-cpft-timeline^="urt:home:"]')) for (const list of root.querySelectorAll(':scope > ul')) scheduleNativeReplyRowSizes(list,'.x-native-home-reply-hidden');
    }

    function cycleUnifiedMediaMode(username) {
        const current=unifiedMediaLocation(),key=unifiedMediaViewerKey().toLowerCase()+':'+username.toLowerCase();
        const mode=/\/media\/?$/.test(current.pathname)?unifiedMediaStates.get(key)?.mode||unifiedMediaIntent(username)||new URLSearchParams(current.search).get('filter')||'mixed':'mixed';
        const modes=isEnabled(userSettings.hideLiveStreams)?['photo','video']:['photo','video','live'];
        return modes[(modes.indexOf(mode)+1)%modes.length];
    }
    const liveMediaMenuSelector = '[role="menu"]';
    let liveMediaMenuOpenTimer;

    function prepareDesktopLiveMediaMenu(event) {
        if (!isEnabled(userSettings.hideLiveStreams)) return;
        if (event.type === 'pointerdown' && (event.button !== 0 || event.pointerType !== 'mouse')) return;
        if (event.type === 'keydown' && !['Enter',' ','ArrowDown'].includes(event.key)) return;
        const tab = event.target?.closest?.('a[role="tab"][aria-haspopup="menu"][href$="/media"]');
        if (!tab || tab.getAttribute('aria-expanded') === 'true') return;
        const page = document.documentElement;
        page.setAttribute('data-x-live-menu-opening', '');
        clearTimeout(liveMediaMenuOpenTimer);
        liveMediaMenuOpenTimer = setTimeout(() => page.removeAttribute('data-x-live-menu-opening'), 500);
    }
    document.addEventListener('pointerdown', prepareDesktopLiveMediaMenu, true);
    document.addEventListener('keydown', prepareDesktopLiveMediaMenu, true);
    function updateLegacyLiveMenu(menus = document.querySelectorAll(liveMediaMenuSelector)) {
        for (const menu of menus) {
            const labels = [...menu.querySelectorAll('[role="menuitem"] span')].map(label => label.textContent.trim());
            if (labels.some(text => /^(?:\u753B\u50CF|\u5199\u771F|Photos?|Images?|\uC0AC\uC9C4|\uC774\uBBF8\uC9C0|\u56FE\u7247|\u5716\u7247)$/i.test(text)) &&
                labels.some(text => /^(?:\u52D5\u753B|Videos?|\uB3D9\uC601\uC0C1|\u89C6\u9891|\u5F71\u7247)$/i.test(text))) {
                updateUnifiedLiveMenu(menu, '[role="menuitem"]');
                const page = document.documentElement;
                if (page.getAttribute('data-x-live-menu-opening') === '' && menu.querySelector('[data-testid="Dropdown"]')) {
                    page.setAttribute('data-x-live-menu-opening', 'settling');
                    clearTimeout(liveMediaMenuOpenTimer);
                    liveMediaMenuOpenTimer = setTimeout(() => page.removeAttribute('data-x-live-menu-opening'), 120);
                }
            }
        }
    }
    function updateUnifiedLiveMenu(menu, selector = '[role="menuitemradio"]') {
        if(!menu)return;
        for(const item of menu.querySelectorAll(selector)) {
            if(!/ライブ|Live|라이브|直播/i.test(item.textContent))continue;
            if(isEnabled(userSettings.hideLiveStreams)){if(!item.hasAttribute('data-x-hidden-live'))item.setAttribute('data-x-hidden-live','');if(item.style.display!=='none')item.style.setProperty('display','none','important');}
            else if(item.hasAttribute('data-x-hidden-live')){item.removeAttribute('data-x-hidden-live');item.style.removeProperty('display');}
        }
    }
    function interceptUnifiedMediaPress(event) {
        if(event.button!==0||event.metaKey||event.altKey||!isNewXUi())return;
        const ctrlShift=event.ctrlKey&&event.shiftKey;if((event.ctrlKey||event.shiftKey)&&!ctrlShift)return;
        const tab=event.target?.closest?.('[role="tab"]'),list=tab?.closest('[role="tablist"]');
        if(tab&&list?.closest('main')&&tab===[...list.querySelectorAll('[role="tab"]')].at(-1)&&unifiedMediaProfile()) {
            const current=/\/media\/?$/.test(unifiedMediaLocation().pathname);
            if(ctrlShift||!isEnabled(userSettings.openMediaFromPhoto)||!current){event.preventDefault();event.stopImmediatePropagation();}
        }
    }
    document.addEventListener('pointerdown',interceptUnifiedMediaPress,true);
    document.addEventListener('mousedown',interceptUnifiedMediaPress,true);
    document.addEventListener('click',event=>{
        if(event.defaultPrevented||event.button!==0||event.metaKey||event.altKey||!isNewXUi())return;
        const ctrlShift=event.ctrlKey&&event.shiftKey;if((event.ctrlKey||event.shiftKey)&&!ctrlShift)return;
        const tab=event.target?.closest?.('[role="tab"]'),list=tab?.closest('[role="tablist"]');
        const match=unifiedMediaLocation().pathname.match(/^\/([a-z0-9_]{1,15})(?:\/(?:all|media|with_replies|reposts|highlights|likes))?\/?$/i);
        if(!match||!isProfileUsername(match[1]))return;
        if(tab&&list?.closest('main')) {
            const tabs=[...list.querySelectorAll('[role="tab"]')];
            if(tab===tabs[0]&&!/\/all\/?$/.test(unifiedMediaLocation().pathname)&&isEnabled(userSettings.openProfileFromAll)){event.preventDefault();event.stopImmediatePropagation();navigate('/'+match[1]+'/all');}
            else if(tab===tabs.at(-1)) {
                const current=/\/media\/?$/.test(unifiedMediaLocation().pathname);
                if(current&&isEnabled(userSettings.openMediaFromPhoto)&&!ctrlShift)return;
                event.preventDefault();event.stopImmediatePropagation();
                navigate('/'+match[1]+'/media',ctrlShift?'?filter='+cycleUnifiedMediaMode(match[1]):current?'?view=mixed':'');
            }
            return;
        }
        if(ctrlShift){const link=event.target?.closest?.('a[href]');if(link){try{const target=new URL(link.getAttribute('href'),location.href);if(target.origin===location.origin&&target.pathname.toLowerCase()==='/'+match[1].toLowerCase()+'/media'){event.preventDefault();event.stopImmediatePropagation();navigate(target.pathname,'?filter='+cycleUnifiedMediaMode(match[1]));}}catch(_){}}}
    },true);

    const modernAllHidden = new Set();
    const nativeAllMarkers = new Map();
    const nativeAllThreadLines = new Map();
    function nativeProfileTweetInfo(article) {
        const cell=article.closest('[data-navigation-stop][data-href]');
        if (!cell || article.closest('[data-slot="embedded-tweet-frame"]')) return null;
        const href = cell.getAttribute('data-href') || '';
        const id = href.match(/\/status\/(\d+)/)?.[1];if (!id) return null;
        const handle = href.match(/(?:^|\/)([a-z0-9_]{1,15})\/status\/\d+/i)?.[1];
        const avatar=[...article.querySelectorAll('img[alt^="@"]')].find(node=>!node.closest('[data-slot="embedded-tweet-frame"]'));
        const author=(handle || avatar?.getAttribute('alt') || '').replace(/^@/,'').toLowerCase();
        const context=[...article.querySelectorAll('[data-x-reply-context], [id$="-reply"]')].find(node=>!node.closest('[data-slot="embedded-tweet-frame"]'));
        const text=[...article.querySelectorAll('[data-testid="tweetText"], div[lang]')].find(node=>!node.closest('[data-slot="embedded-tweet-frame"]'));
        let target='';
        try {const targets=[...context?.querySelectorAll('a[href]') || []].map(link=>new URL(link.getAttribute('href'),location.origin).pathname.match(/^\/([a-z0-9_]{1,15})\/?$/i)?.[1]?.toLowerCase()).filter(Boolean);target=targets.find(name=>name!==author) || targets[0] || '';} catch (_) {}
        target=replyTargets.get(id) || target || text?.textContent.trim().match(/^@([a-z0-9_]{1,15})(?:\s|$)/i)?.[1]?.toLowerCase() || '';
        const repost=Boolean(cell.querySelector('[data-testid="socialContext"] svg[data-icon^="icon-repost"]'));
        return {id,cell,author,target,repost,reply:Boolean(context || replyParentIds.has(id))};
    }
    const nativeShortReplies = new Map();
    const nativeShortReplyCards = new Map();
    let nativeShortReplyRequest = null;
    const nativeShortReplyParams = {"id":"SOkWoi8eL9IQW0dw1Z0Pjg","name":"TweetDetail","operationKind":"query","text":null,"metadata":{}};
    const nativeShortReplyVariables = {"cursor":null,"rankingMode":null,"referrer":null,"withFocalTweet":true,"__relay_internal__pv__xclientsfeaturesappviewerisloggedinrelayprovider":true,"__relay_internal__pv__replydownvoteenabledrelayprovider":false,"__relay_internal__pv__xclientsfeaturestweetcomponentspostctapostctafetchenabledrelayprovider":false,"__relay_internal__pv__xclientsfeaturestweetcomponentsgrokanalyzepostrelayprovider":true,"__relay_internal__pv__xclientsfeaturestranslationgroktranslatedpostenabledrelayprovider":true,"__relay_internal__pv__xclientsfeaturestranslationnoteautotranslationenabledrelayprovider":true,"__relay_internal__pv__composerv2enabledrelayprovider":false,"__relay_internal__pv__xclientsfeaturestweetliveeventpostcontextliveeventpostcontextenabledrelayprovider":true,"__relay_internal__pv__xclientsfeaturestweetsportspostcontextenabledrelayprovider":false,"__relay_internal__pv__timelineuserbioautotranslationrelayprovider":true};


    function nativeThreadParent(read, tweet) {
        const link = read(tweet?.reply_to_results);
        const parent = read(link?.result) || link;
        return String(parent?.rest_id || read(parent?.tweet)?.rest_id || read(tweet?.legacy)?.in_reply_to_status_id_str || '');
    }

    function nativeThreadAuthor(read, tweet) {
        const core = read(tweet?.core);
        const results = read(core?.user_results);
        const author = read(results?.result);
        return String(author?.rest_id || read(tweet?.legacy)?.user_id_str || '');
    }

    function nativeThreadBody(read, tweet) {
        const details = read(tweet?.details);
        const legacy = read(tweet?.legacy);
        const queue = [details, read(details?.text), read(details?.full_text), read(details?.text_with_entities)];
        for (let index = 0; index < queue.length && index < 24; index++) {
            const item = queue[index];
            if (typeof item === 'string' && item.trim()) return item;
            if (!item || typeof item !== 'object') continue;
            for (const key of ['text','full_text','fullText','text_with_entities','content','plain_text','raw_text']) {
                if (item[key] != null) queue.push(read(item[key]));
            }
        }
        return legacy?.full_text || '';
    }

    function confirmNativeThreadReply(read, record, rootId, authorId) {
        if (!record || nativeThreadParent(read, record) !== rootId ||
            nativeThreadAuthor(read, record) !== authorId) return null;
        const text = nativeThreadBody(read, record);
        return text ? {id:String(record.rest_id), text} : null;
    }

    function recoverNativeThreadReply(root, tweets, hidden, source, requestAllowed) {
        const read = value => value?.__ref ? source.get(value.__ref) : value;
        const authorId = nativeThreadAuthor(read, modernXTweetRecord(root.id));
        if (!authorId) return null;
        const mounted = new Set(tweets.map(tweet => tweet.id));
        const missing = new Set();
        for (const tweet of hidden) {
            if (tweet.author === root.author) continue;
            const parent = nativeThreadParent(read, modernXTweetRecord(tweet.id));
            if (/^\d+$/.test(parent) && !mounted.has(parent)) missing.add(parent);
        }
        if (missing.size !== 1) return null;
        const id = missing.values().next().value;
        const key = unifiedMediaViewerKey() + ':' + root.id + ':' + id;
        const cached = confirmNativeThreadReply(read, modernXTweetRecord(id), root.id, authorId) || nativeShortReplies.get(key)?.reply;
        if (cached) return cached;
        if (!requestAllowed || nativeShortReplyRequest || nativeShortReplies.has(key)) return null;
        const network = modernRelayRuntime?.environment?.getNetwork?.();
        if (typeof network?.execute !== 'function') return null;
        if (nativeShortReplies.size >= 64) nativeShortReplies.delete(nativeShortReplies.keys().next().value);
        const attempt = {reply:null};
        nativeShortReplies.set(key, attempt);nativeShortReplyRequest = attempt;
        let subscription;
        const finish = () => {
            if (nativeShortReplyRequest !== attempt) return;
            clearTimeout(timer);nativeShortReplyRequest = null;
            queueMicrotask(() => refreshNativeAllReplies(false));
        };
        const timer = setTimeout(() => {subscription?.unsubscribe?.();finish();}, 4000);
        queueMicrotask(() => {
            if (nativeShortReplyRequest !== attempt) return;
            try {
                subscription = network.execute(nativeShortReplyParams, {...nativeShortReplyVariables, focalTweetId:root.id}, {force:true}).subscribe({
                    next(payload) {
                        const queue = [payload?.data];
                        for (let i = 0; i < queue.length && i < 8000; i++) {
                            const item = queue[i];
                            if (!item || typeof item !== 'object') continue;
                            if (item.__typename === 'Tweet' && String(item.rest_id) === id) {
                                attempt.reply = confirmNativeThreadReply(value=>value, item, root.id, authorId);
                                if (attempt.reply) break;
                            }
                            for (const [name, value] of Object.entries(item)) {
                                if (value && typeof value === 'object' && !/^(?:quoted_status|retweeted_status|reply_to_results)/.test(name)) queue.push(value);
                            }
                        }
                    }, error:finish, complete:finish
                });
            } catch (_) {finish();}
        });
        return attempt.reply;
    }

    function updateNativeShortReplyCard(cell, reply, profile, showMarker) {
        let card = nativeShortReplyCards.get(cell);
        if (!card || card.dataset.replyId !== reply.id) {
            card?.remove();
            card = document.createElement('div');
            card.dataset.xNativeShortReply = '';
            card.dataset.replyId = reply.id;
            card.style.cssText = 'display:flex;gap:10px;margin-top:12px;padding-top:10px;border-top:1px solid var(--x-border-divider,#333);white-space:pre-wrap;overflow-wrap:anywhere';
            const avatar = cell.querySelector('img[alt^="@"]');
            const gutter = document.createElement('div');
            gutter.style.cssText = 'width:40px;flex:none;text-align:center';
            if (avatar?.src) {
                const icon = document.createElement('img');
                icon.src = avatar.src;icon.alt = '';icon.style.cssText = 'width:36px;height:36px;border-radius:50%;display:block;margin:auto';
                gutter.appendChild(icon);
            }
            const marker = document.createElement('span');
            marker.className = 'x-hidden-reply-marker';
            marker.textContent = '▾';marker.setAttribute('aria-hidden','true');gutter.appendChild(marker);
            const link = document.createElement('a');
            link.href = '/' + profile + '/status/' + reply.id;link.textContent = reply.text;
            link.style.cssText = 'color:inherit;text-decoration:none;min-width:0';
            link.addEventListener('click', event => event.stopPropagation());
            card.append(gutter,link);cell.appendChild(card);nativeShortReplyCards.set(cell,card);
        }
        const marker = card.querySelector('.x-hidden-reply-marker');
        marker.hidden = !showMarker;
        marker.style.color = getAccentColor();
    }


    function nativeAllProfile() {
        return (location.pathname.match(/^\/([a-z0-9_]{1,15})\/all\/?$/i) ||
            modernXBackgroundLocation().pathname.match(/^\/([a-z0-9_]{1,15})\/all\/?$/i))?.[1]?.toLowerCase();
    }

    function nativeProfileReplyTarget(tweet, profile, viewer, getThreadPost) {
        const visited = new Set();
        for (let current = tweet; current && !visited.has(current.id) && visited.size < 20;) {
            visited.add(current.id);
            const parent = current.parentId ? getThreadPost(current.parentId) : null;
            const target = parent?.author || current.target;
            if (target && target !== profile && target !== viewer) return target;
            if (!parent || parent.author !== profile) break;
            current = parent;
        }
        return '';
    }

    function updateNativeThreadLine(cell, childImage) {
        const avatar = cell.querySelector('img[alt^="@"]');
        if (!avatar || !childImage) return false;
        const head = avatar.getBoundingClientRect(), tail = childImage.getBoundingClientRect();
        const box = cell.getBoundingClientRect();
        const center = head.left + head.width / 2;
        if (!head.width || !tail.width || tail.top <= head.bottom || Math.abs(center - (tail.left + tail.width / 2)) > 8) return false;
        let top = head.bottom;
        const gutter = avatar.closest('[data-post-avatar]')?.parentElement;
        if (gutter) for (const segment of gutter.querySelectorAll('div,span')) {
            const rect = segment.getBoundingClientRect();
            if (rect.width < 1 || rect.width > 4 || rect.height < 8 ||
                Math.abs(rect.left + rect.width / 2 - center) > 3 || rect.top > head.bottom + 8) continue;
            top = Math.max(top, rect.bottom);
        }
        if (tail.top - top <= 2) return false;
        let line = nativeAllThreadLines.get(cell);
        if (!line) {
            line = document.createElement('span');
            line.dataset.xNativeAllThreadLine = '';
            line.setAttribute('aria-hidden','true');
            cell.appendChild(line);nativeAllThreadLines.set(cell,line);
        }
        const css = 'position:absolute;pointer-events:none;z-index:1;width:2px;background:var(--x-border-divider,#333);left:' +
            (center-box.left-1) + 'px;top:' + (top-box.top) + 'px;height:' + (tail.top-top) + 'px';
        if (line.dataset.geometry !== css) {line.style.cssText=css;line.dataset.geometry=css;}
        return true;
    }

    function refreshNativeAllReplies(requestAllowed = true) {
        if (!isNewXUi()) return;
        const profile = nativeAllProfile();
        const active=Boolean(profile && isEnabled(userSettings.hideOtherMentionsInAll));
        const desired=new Set(),marked=new Map(),restored=new Set(),lines=new Set(),ready=[];
        if (active) {
            const viewer=modernXViewerHandle().toLowerCase();
            const source = modernXSource();
            for (const root of document.querySelectorAll('[data-cpft-timeline^="urt:profile-all:"]')) {
                if (!nativeProfileAllTimelineMatches(root.getAttribute('data-cpft-timeline').toLowerCase(), profile)) continue;
                ready.push(root);
                const byId = new Map();
                const read = value => value?.__ref ? source?.get(value.__ref) : value;
                const recipientOf = record => {
                    const users = read(record?.reply_to_user_results);
                    const recipient = read(users?.result) || read(users?.user) || users;
                    return String(read(recipient?.core)?.screen_name || read(recipient?.legacy)?.screen_name || recipient?.screen_name || '').toLowerCase();
                };
                const rows = Array.from(root.querySelectorAll('ul > li[data-index]'), row => {
                    const tweets = Array.from(row.querySelectorAll('article'), nativeProfileTweetInfo).filter(Boolean);
                    for (const tweet of tweets) {
                        const record = source && modernXTweetRecord(tweet.id);
                        tweet.parentId = nativeThreadParent(read, record) || replyParentIds.get(tweet.id);
                        tweet.target = recipientOf(record) || tweet.target;
                        if (tweet.parentId) tweet.reply = true;
                        byId.set(tweet.id, tweet);
                    }
                    for (let i = 1; i < tweets.length; i++) {
                        const tweet = tweets[i], previous = tweets[i - 1];
                        if (!tweet.repost) {
                            tweet.reply = true;
                            if (!tweet.parentId && !tweet.target && previous.author && previous.author !== tweet.author) tweet.target = previous.author;
                        }
                    }
                    return {row, tweets};
                });
                const getThreadPost = id => {
                    if (byId.has(id)) return byId.get(id);
                    const record = source && modernXTweetRecord(id);
                    const author = record ? unifiedMediaAuthor(source, record) : '';
                    const target = recipientOf(record) || replyTargets.get(id) || '';
                    const item = author || target ? {id, author, target, parentId:nativeThreadParent(read, record) || replyParentIds.get(id)} : null;
                    byId.set(id,item);
                    return item;
                };
                const hiddenPosts = new Set();
                const fallbackMarkers = new Map();
                for (const {row, tweets} of rows) {
                    const hidden = new Set();
                    let outgoingHidden = false;
                    for (const tweet of tweets) {
                        if (tweet.repost || !tweet.author) continue;
                        if (tweet.author !== profile) {
                            if (tweet.reply) hidden.add(tweet);
                            continue;
                        }
                        const target = nativeProfileReplyTarget(tweet, profile, viewer, getThreadPost);
                        if (!target) continue;
                        if (profile === viewer && !isEnabled(userSettings.hideFollowedMentionsInAll) &&
                            followingByUsername.get(target) !== false) continue;
                        hidden.add(tweet);
                        outgoingHidden = true;
                    }
                    if (outgoingHidden && !tweets.some(tweet => !hidden.has(tweet) && (tweet.author === profile || tweet.repost))) {
                        for (const tweet of tweets) if (tweet.author && tweet.author !== profile && !tweet.repost) hidden.add(tweet);
                    }
                    for (const tweet of hidden) hiddenPosts.add(tweet);
                    if (tweets.length && hidden.size === tweets.length) {
                        for (const child of row.children) desired.add(child);
                        continue;
                    }
                    for (const tweet of hidden) desired.add(tweet.cell);
                    const rootPost = tweets[0];
                    if (source && outgoingHidden && rootPost?.author === profile && !rootPost.repost && !hidden.has(rootPost)) {
                        const reply = recoverNativeThreadReply(rootPost, tweets, hidden, source, requestAllowed);
                        if (reply) {
                            updateNativeShortReplyCard(rootPost.cell, reply, profile, isEnabled(userSettings.showHiddenReplyMarker));
                            restored.add(rootPost.cell);
                            const childImage = nativeShortReplyCards.get(rootPost.cell)?.querySelector('img');
                            if (updateNativeThreadLine(rootPost.cell, childImage)) lines.add(rootPost.cell);
                        }
                    }
                    if (!hidden.size || !isEnabled(userSettings.showHiddenReplyMarker)) continue;
                    const firstVisible = tweets.find(tweet => !hidden.has(tweet));
                    let previousVisible = null;
                    for (const tweet of tweets) {
                        if (!hidden.has(tweet)) {
                            previousVisible = tweet;
                            continue;
                        }
                        const anchor = previousVisible || firstVisible;
                        if (anchor) fallbackMarkers.set(tweet, anchor);
                    }
                }
                if (isEnabled(userSettings.showHiddenReplyMarker)) for (const tweet of hiddenPosts) {
                    let anchor = null;
                    const visited = new Set([tweet.id]);
                    for (let parentId = tweet.parentId; parentId && !visited.has(parentId) && visited.size < 20;) {
                        visited.add(parentId);
                        const parent = getThreadPost(parentId);
                        if (parent?.cell && parent.author === profile && !hiddenPosts.has(parent)) {anchor = parent;break;}
                        parentId = parent?.parentId;
                    }
                    anchor ||= fallbackMarkers.get(tweet);
                    if (anchor && !restored.has(anchor.cell)) marked.set(anchor.cell, anchor.id);
                }
                const visible = rows.flatMap(({tweets})=>tweets).filter(tweet=>!hiddenPosts.has(tweet));
                for (let i = 1; i < visible.length; i++) {
                    const parent = visible[i-1], child = visible[i];
                    if (child.parentId === parent.id && child.author === profile && parent.author === profile &&
                        !parent.repost && !child.repost && !restored.has(parent.cell) &&
                        updateNativeThreadLine(parent.cell, child.cell.querySelector('img[alt^="@"]'))) lines.add(parent.cell);
                }
            }
        }
        for (const [cell,line] of nativeAllThreadLines) if (!lines.has(cell) || !cell.isConnected) {line.remove();nativeAllThreadLines.delete(cell);}
        for (const cell of modernAllHidden) if (!cell.isConnected || !desired.has(cell) && (!isEnabled(userSettings.hideOtherMentionsInAll) || nativeReplyRootMatches(cell,'urt:profile-all:',profile) || !nativeReplyRootMatches(cell,'urt:profile-all:'))) {cell.classList.remove('x-native-all-reply-hidden');modernAllHidden.delete(cell);}
        for (const cell of desired) {if (!cell.classList.contains('x-native-all-reply-hidden')) cell.classList.add('x-native-all-reply-hidden');modernAllHidden.add(cell);}
        for (const root of ready) if (!root.hasAttribute('data-x-all-filter-ready')) root.setAttribute('data-x-all-filter-ready','');
        for (const [cell,card] of nativeShortReplyCards) if (!restored.has(cell) || !cell.isConnected) {
            if (!active && isEnabled(userSettings.hideOtherMentionsInAll) && cell.isConnected && nativeReplyRootMatches(cell,'urt:profile-all:')) continue;
            card.remove();nativeShortReplyCards.delete(cell);
        }
        for (const [cell,marker] of nativeAllMarkers) if (!marked.has(cell) || !cell.isConnected) {marker.remove();nativeAllMarkers.delete(cell);}
        for (const [cell,id] of marked) {
            const avatar=[...cell.querySelectorAll('img[alt^="@"]')].find(node=>!node.closest('[data-slot="embedded-tweet-frame"]'));if (!avatar) continue;
            let marker=nativeAllMarkers.get(cell);
            if (!marker) {marker=document.createElement('div');marker.className='x-hidden-reply-marker x-native-hidden-reply-marker';marker.innerHTML='<svg viewBox="0 -960 960 960" aria-hidden="true" style="width:18px;height:18px;display:block;fill:currentColor;flex:0 0 18px"><path d="M480-360 280-560h400L480-360Z"/></svg>';cell.appendChild(marker);nativeAllMarkers.set(cell,marker);}
            const rect=cell.getBoundingClientRect(),image=avatar.getBoundingClientRect(),accent=typeof getAccentColor==='function' ? getAccentColor() : '#00ba7c';
            const css='position:absolute;left:'+(image.left-rect.left+image.width/2-8)+'px;top:'+(image.bottom-rect.top+1)+'px;z-index:3;width:16px;height:16px;display:flex;align-items:center;justify-content:center;pointer-events:none;background:var(--x-bg-primary,#000);color:'+accent;
            if (marker.dataset.geometry!==css) {marker.style.cssText=css;marker.dataset.geometry=css;}marker.dataset.tweetId=id;
        }
        for (const root of document.querySelectorAll('[data-cpft-timeline^="urt:profile-all:"]')) for (const list of root.querySelectorAll('ul')) scheduleNativeReplyRowSizes(list,'.x-native-all-reply-hidden');
    }
    function refreshLiveLegacyGrid() {
        const enabled=isNewXUi() && isEnabled(userSettings.revertMediaCarousel);
        let style=document.getElementById('x-live-legacy-grid-style');
        if (!style) {
            style=document.createElement('style');style.id='x-live-legacy-grid-style';
            style.textContent='[data-x-picture-frame]{padding-bottom:0!important;height:auto!important;border-radius:16px!important;overflow:hidden!important}' +
                '[data-x-picture-layer]{position:static!important}' +
                '[data-x-picture-carousel],[data-x-picture-wrap]{height:auto!important;margin:0!important;--x-carousel-bleed-start:0px;--x-carousel-bleed-end:0px}' +
                '[data-x-picture-carousel] > :not([data-x-picture-wrap]){display:none!important}' +
                '[data-x-picture-grid]{display:grid!important;grid-template-columns:repeat(6,minmax(0,1fr))!important;grid-template-rows:repeat(2,minmax(0,1fr))!important;aspect-ratio:16/9!important;width:100%!important;height:auto!important;gap:2px!important;padding:0!important;overflow:hidden!important;scroll-snap-type:none!important}' +
                '[data-x-picture-grid="2"]{grid-template-rows:minmax(0,1fr)!important}' +
                '[data-x-picture-grid] > *{position:relative;grid-column:span 3!important;min-width:0!important;width:auto!important;min-height:0!important;height:100%!important;aspect-ratio:auto!important;border:0!important;border-radius:0!important}' +
                '[data-x-picture-grid="3"] > :first-child{grid-row:span 2!important}' +
                '[data-x-picture-grid="5"] > :nth-child(n+3),[data-x-picture-grid="many"] > *{grid-column:span 2!important}' +
                '[data-x-picture-grid="many"] > :nth-child(n+7){display:none!important}' +
                '[data-x-picture-grid] a[href*="/photo/"],[data-x-picture-grid] [style*="aspect-ratio"]{display:block;width:100%!important;height:100%!important;aspect-ratio:auto!important}' +
                '[data-x-picture-grid] img,[data-x-picture-grid] video{width:100%!important;height:100%!important;object-fit:cover!important}' +
                '.x-picture-more{position:absolute!important;inset:0!important;display:flex!important;align-items:center;justify-content:center;background:#0008;color:#fff;font-size:24px;font-weight:700;pointer-events:none;z-index:2}';
            (document.head || document.documentElement).appendChild(style);
        }
        const wanted=new Set();
        if (enabled) for (const carousel of document.querySelectorAll('main article [class~="group/slides"], main article [class~="group/carousel"]')) {
            const grid=carousel.querySelector('.overflow-x-auto, [data-scroll-fade]'),count=grid?.children.length || 0;
            if (count<2 || count>100) continue;
            const photoLink = 'a[href*="/photo/"]';
            const videoPlayer = 'video, [data-press-control] .aspect-video';
            if ([...grid.children].some(node =>
                !node.matches(photoLink) && !node.querySelector(photoLink + ', ' + videoPlayer)
            )) continue;
            const wrap=grid.parentElement,layer=carousel.parentElement,frame=layer?.parentElement;
            if (wrap?.parentElement!==carousel || !frame?.style.paddingBottom) continue;
            wanted.add(grid);
            grid.style.removeProperty('--x-picture-rows');grid.style.removeProperty('--x-picture-ratio');
            for (const [element,name,value] of [[grid,'grid',count>=6 ? 'many' : String(count)],[wrap,'wrap',''],[carousel,'carousel',''],[layer,'layer',''],[frame,'frame','']]) if (element.getAttribute('data-x-picture-'+name)!==value) element.setAttribute('data-x-picture-'+name,value);
            const cell=grid.children[5];let more=grid.querySelector('.x-picture-more');
            if (count>6) {
                if (!more || more.parentElement!==cell) {more?.remove();more=document.createElement('span');more.className='x-picture-more';more.setAttribute('aria-hidden','true');cell.appendChild(more);}
                if (more.textContent!=='+'+(count-6)) more.textContent='+'+(count-6);
            } else more?.remove();
        }
        for (const grid of document.querySelectorAll('[data-x-picture-grid]')) if (!wanted.has(grid)) {
            const carousel=grid.closest('[data-x-picture-carousel]'),layer=carousel?.parentElement,frame=layer?.parentElement,wrap=grid.parentElement;
            for (const element of [grid,wrap,carousel,layer,frame]) if (element) {element.style.removeProperty('--x-picture-rows');element.style.removeProperty('--x-picture-ratio');for (const name of [...element.attributes].map(attr=>attr.name)) if (name.startsWith('data-x-picture-')) element.removeAttribute(name);}
            grid.querySelectorAll('.x-picture-more').forEach(node=>node.remove());
        }
    }
    function nativeRouteIsPending() {
        const state=modernRelayRuntime?.router?.state;
        return state?.status==='pending' || state?.isLoading===true;
    }
    let liveAllPending=false,liveAllFrame=0;
    const pendingNativeReplyLayouts=new Map();
    let nativeReplyLayoutFrame=0;
    function scheduleNativeReplyRowSizes(list,selector) {
        if (!list?.isConnected) return;
        pendingNativeReplyLayouts.set(list,selector);
        if (nativeReplyLayoutFrame) return;
        nativeReplyLayoutFrame=requestAnimationFrame(()=>{
            nativeReplyLayoutFrame=0;
            const jobs=[...pendingNativeReplyLayouts];pendingNativeReplyLayouts.clear();
            if (nativeRouteIsPending()) return;
            const path=modernXBackgroundLocation().pathname.toLowerCase();
            for (const [target,filter] of jobs) {
                if (!target.isConnected) continue;
                const timeline=target.closest('[data-cpft-timeline]')?.getAttribute('data-cpft-timeline').toLowerCase() || '';
                const profile=path.match(/^\/([a-z0-9_]{1,15})\/all\/?$/)?.[1];
                if (timeline.startsWith('urt:profile-all:') && !nativeProfileAllTimelineMatches(timeline, profile)) continue;
                if (timeline.startsWith('urt:home:') && !/^\/home\/?$/.test(path)) continue;
                updateNativeRowSizes(target,filter);
            }
        });
    }
    function runLiveAllFrame() {
        liveAllFrame=0;
        if (!isNewXUi() || nativeRouteIsPending()) return;
        applyModernXStructure();refreshModernTimelineData();
        refreshNativeAllReplies();refreshNativeHomeReplies();
        refreshLiveLegacyGrid();refreshUnifiedMedia();
        ensureShortcutButtons();ensureSettingsButton();positionModernXControls();
    }
    function runLiveAllTweaks() {
        liveAllPending=false;
        if (!isNewXUi()) return;
        const profile = nativeAllProfile();
        document.documentElement.classList.toggle('x-native-all-bootstrap', Boolean(profile && isEnabled(userSettings.hideOtherMentionsInAll)));
        discoverModernTimelines(profile);ensureNativeRowStyle();
        refreshNativeAllReplies();refreshNativeHomeReplies();
        if (!liveAllFrame) liveAllFrame=requestAnimationFrame(runLiveAllFrame);
    }
    function publishAllProfilePreference() {
        document.documentElement.toggleAttribute('data-x-default-all-profile-entry', isEnabled(userSettings.openProfileFromAll));
    }
    function initializeLiveAllTweaks() {
        publishAllProfilePreference();
        if (/^\/[^/]+\/media\/?$/.test(location.pathname)) beginUnifiedMediaOpening(location.pathname,location.search);
        const style=document.createElement('style');style.id='x-native-all-bootstrap';
        style.textContent='html.x-native-all-bootstrap [data-cpft-timeline^="urt:profile-all:"]:not([data-x-all-filter-ready]){visibility:hidden}';
        style.textContent += 'html[data-x-hide-live-menu][data-x-live-menu-opening]' +
            ' [role="menu"]:has([data-testid="Dropdown"]){visibility:hidden!important}';
        document.documentElement.toggleAttribute('data-x-hide-live-menu', isEnabled(userSettings.hideLiveStreams));
        (document.head || document.documentElement).appendChild(style);
        if (isEnabled(userSettings.hideOtherMentionsInAll) && /^\/[^/]+\/all\/?$/.test(location.pathname)) document.documentElement.classList.add('x-native-all-bootstrap');
        const observer=new MutationObserver(records=>{
            if (isEnabled(userSettings.hideLiveStreams)) {
                const menus = new Set();
                for (const record of records) {
                    if (record.type === 'attributes') continue;
                    const target = record.target.nodeType === 1 ? record.target : record.target.parentElement;
                    const menu = target?.closest(liveMediaMenuSelector);
                    if (menu) menus.add(menu);
                    for (const node of record.addedNodes) {
                        if (node.nodeType !== 1) continue;
                        if (node.matches(liveMediaMenuSelector)) menus.add(node);
                        for (const child of node.querySelectorAll(liveMediaMenuSelector)) menus.add(child);
                    }
                }
                if (menus.size) updateLegacyLiveMenu(menus);
            }
            const relevant=records.some(nativeReplyMutationRelevant);
            if (relevant && !photoCardPanel) schedulePhotoCardRefresh();
            if (relevant && !liveAllPending) {liveAllPending=true;queueMicrotask(runLiveAllTweaks);}
        });
        observer.observe(document.documentElement,{childList:true,subtree:true,characterData:true,attributes:true,attributeOldValue:true,attributeFilter:['class','data-href','href','data-index','data-cpft-timeline']});
        queueMicrotask(runLiveAllTweaks);
    }

    function discoverModernTimelines(profile) {
        const unidentified = [];
        for (const root of document.querySelectorAll('main div[style*="overflow-anchor:"]')) {
            if (!root.querySelector(':scope > ul') || root.hasAttribute('data-cpft-timeline')) continue;
            const id=modernXProps(root,props=>typeof props.timelineId==='string' && props.timelineId.startsWith('urt:') ? props.timelineId : null,55);
            if (id) root.setAttribute('data-cpft-timeline',id);
            else if (profile && root.querySelector(':scope > ul > li[data-index] [data-navigation-stop][data-href*="/status/"]')) unidentified.push(root);
        }
        if (profile && unidentified.length === 1 &&
            !document.querySelector('main [data-cpft-timeline^="urt:profile-all:"]')) {
            const avatar = modernXProfileHeader()?.querySelector('a[href$="/photo"]');
            if ((avatar?.getAttribute('href') || '').toLowerCase().endsWith('/' + profile + '/photo')) {
                unidentified[0].setAttribute('data-cpft-timeline', 'urt:profile-all:' + profile);
            }
        }
    }
    function modernXRouterNavigate(pathname, search='',statePatch=null,replace=false) {
        const router=resolveModernXRouter();
        if(!router)return false;
        try {const options={to:pathname,search:Object.fromEntries(new URLSearchParams(search)),replace};if(statePatch)options.state=previous=>({...previous,...statePatch});const result=router.navigate(options);result?.catch?.(()=>{});return true;}catch(_){return false;}
    }

    const nativeRowLayouts = new WeakMap();
    function stableNativeRowMeasurements(virtualizer) {
        if (!virtualizer) return null;
        if (virtualizer.__xCustomRowMeasurements) return virtualizer.__xCustomRowMeasurements;
        const original=virtualizer.resizeItem,meta={hiddenKeys:new Set()};
        try {
            virtualizer.resizeItem=(index,size)=> {
                if (!Number.isInteger(index) || index<0 || index>=virtualizer.options.count) return original.call(virtualizer,index,size);
                const key=virtualizer.options.getItemKey(index),hidden=meta.hiddenKeys.has(key),target=hidden ? 0 : size;
                if (hidden && virtualizer.itemSizeCache.get(key)===target) return;
                return original.call(virtualizer,index,target);
            };
            virtualizer.__xCustomRowMeasurements=meta;return meta;
        } catch (_) {return null;}
    }
    function updateNativeRowSizes(list, selector) {
        if (!list?.isConnected) return false;
        const previous=nativeRowLayouts.get(list) || new Set();
        const hidden=new Set(),changes=[];
        const virtualizer=modernXProps(list,props=>{
            const value=props.virtualizer;
            return typeof value?.resizeItem==='function' && typeof value.options?.getItemKey==='function' && value.itemSizeCache?.get ? value : null;
        },55);
        const measurements=stableNativeRowMeasurements(virtualizer);
        const legacy=list.__xModernCompactRows;
        if (legacy || list.querySelector('[data-x-modern-zero-row]')) {
            for (const row of list.children) {if (row.style?.translate) row.style.removeProperty('translate');row.removeAttribute?.('data-x-modern-zero-row');}
            if (legacy?.baseHeight) list.style.height=legacy.baseHeight;
            else if (typeof virtualizer?.getTotalSize==='function') list.style.height=virtualizer.getTotalSize()+'px';
            try {delete list.__xModernCompactRows;} catch (_) {}
            document.getElementById('x-modern-zero-row-style')?.remove();
        }
        for (const row of list.children) {
            if (!row.matches('li[data-index]')) continue;
            const content=[...row.children].filter(child=>child.tagName!=='TEMPLATE');
            const isHidden=content.length>0 && content.every(child=>child.matches(selector) || (!child.hasAttribute('data-href') && child.children.length===1 && child.firstElementChild.matches(selector)));
            if (isHidden) {hidden.add(row);if (!row.hasAttribute('data-x-native-collapsed')) row.setAttribute('data-x-native-collapsed','');}
            else if (row.hasAttribute('data-x-native-collapsed')) row.removeAttribute('data-x-native-collapsed');
            if (!virtualizer) continue;
            const index=Number(row.dataset.index);
            if (!Number.isInteger(index) || index<0 || index>=virtualizer.options.count) continue;
            const key=virtualizer.options.getItemKey(index),wasHidden=measurements?.hiddenKeys.has(key);
            if (measurements) {if (isHidden) measurements.hiddenKeys.add(key);else measurements.hiddenKeys.delete(key);}
            if (!isHidden && !previous.has(row) && !wasHidden) continue;
            const size=isHidden ? 0 : row.offsetHeight;
            if ((isHidden || size>0) && virtualizer.itemSizeCache.get(key)!==size) changes.push({row,index,key,size});
        }
        nativeRowLayouts.set(list,hidden);
        if (!virtualizer || virtualizer.options.horizontal) return false;
        for (const item of changes) {
            if (item.row.parentElement===list && Number(item.row.dataset.index)===item.index && virtualizer.options.getItemKey(item.index)===item.key) virtualizer.resizeItem(item.index,item.size);
        }
        return true;
    }
    function ensureNativeRowStyle() {
        if (document.getElementById('x-native-collapsed-row-style')) return;
        const style=document.createElement('style');style.id='x-native-collapsed-row-style';
        style.textContent='li[data-x-native-collapsed]{height:0!important;min-height:0!important;margin:0!important;padding:0!important;border:0!important;overflow:hidden!important}';
        (document.head || document.documentElement).appendChild(style);
    }
    const compactProfileRows=new Map();
    function restoreCompactProfileActions() {
        for (const [row,old] of compactProfileRows) {
            for (const [name,value] of Object.entries(old)) if (value) row.style.setProperty(name,value);else row.style.removeProperty(name);
            row.removeAttribute('data-x-compact-profile-actions');
            row.removeAttribute('data-x-compact-blocked-actions');
            for (const message of row.querySelectorAll('[data-x-compact-message]')) message.removeAttribute('data-x-compact-message');
            row.querySelectorAll('.x-compact-message-symbol').forEach(node=>node.remove());
        }
        compactProfileRows.clear();
        setInlineProfileActions(null);
        setCompactEditProfile(null);
    }
    let inlineProfileActions = null;
    function setInlineProfileActions(next) {
        if (next && inlineProfileActions && next.every((node,index)=>node===inlineProfileActions[index])) return;
        if (inlineProfileActions) for (const node of inlineProfileActions) {
            node?.removeAttribute('data-x-profile-action-order');
            node?.style.removeProperty('--x-profile-control-offset');
        }
        inlineProfileActions = next;
        if (next) for (const [index,node] of next.entries()) node?.setAttribute('data-x-profile-action-order', String(index));
    }
    function compactInlineProfileActions() {
        const more = document.querySelector('main [data-testid="primaryColumn"] button[data-testid="userActions"]');
        const row = more?.parentElement;
        if (!row || more.closest('article')) {setInlineProfileActions(null);return;}
        const message = row.querySelector('[data-testid="sendDMFromProfile"]');
        const follow = row.querySelector('button[data-testid$="-follow"],button[data-testid$="-unfollow"]');
        if (!follow) {setInlineProfileActions(null);return;}
        const direct = node => Array.from(row.children).find(child=>child===node || child.contains(node));
        const messageSlot = direct(message), moreSlot = direct(more);
        setInlineProfileActions([row, messageSlot, direct(follow), moreSlot, row.parentElement?.parentElement]);
        const guide = follow.getBoundingClientRect();
        if (!guide.height) return;
        for (const [button, slot] of [[message,messageSlot],[more,moreSlot]]) {
            if (!button || !slot) continue;
            const box = button.getBoundingClientRect();
            if (!box.height) continue;
            const previous = Number.parseFloat(slot.style.getPropertyValue('--x-profile-control-offset')) || 0;
            const wanted = previous + guide.top + guide.height / 2 - box.top - box.height / 2;
            const offset = Math.max(-12, Math.min(12, Math.round(wanted * 10) / 10));
            if (previous !== offset) slot.style.setProperty('--x-profile-control-offset', offset + 'px');
        }
    }
    let compactEditProfile = null;
    function setCompactEditProfile(button) {
        if (compactEditProfile === button) return;
        compactEditProfile?.removeAttribute('data-x-compact-edit-profile');
        compactEditProfile = button;
        button?.setAttribute('data-x-compact-edit-profile','');
    }
    const inlineProfileSettingsHost = ':is([data-x-profile-action-order="4"], :has([data-x-compact-edit-profile])):has(> .x-custom-extras-settings-wrapper):not([data-x-profile-header], [data-x-profile-header] *)';

    function ensureInlineProfileActionStyles() {
        if (document.getElementById('x-inline-profile-actions-style')) return;
        const style = document.createElement('style');
        style.id = 'x-inline-profile-actions-style';
        style.textContent = '[data-x-profile-action-order="0"]{display:flex!important;flex-direction:row!important;align-items:center!important;gap:5px!important}' +
            '[data-x-profile-action-order="0"]:has([data-x-profile-action-order="2"] button[data-testid$="-follow"]){position:relative;inset-block-start:2px}' +
            '[data-x-profile-action-order="1"]{order:1!important;margin:0!important}' +
            '[data-x-profile-action-order="2"]{order:2!important;margin:0!important;width:81px!important;min-width:0!important}' +
            '[data-x-profile-action-order="3"]{order:3!important;margin:0!important}' +
            ':is([data-x-profile-action-order="1"],[data-x-profile-action-order="3"]){position:relative;top:var(--x-profile-control-offset,0px)}' +
            '[data-x-profile-action-order="2"] > div{min-width:0!important;width:100%!important}' +
            '[data-x-profile-action-order="0"] button[data-testid]{margin:0!important}' +
            '[data-x-profile-action-order="2"] button{width:100%!important;min-width:0!important;min-height:32px!important;height:32px!important;padding-inline:5px!important}' +
            '[data-x-profile-action-order="2"] button span{font-size:11px!important}' +
            inlineProfileSettingsHost + ' > .x-custom-extras-settings-wrapper{right:43px!important;translate:0 5px}' +
            inlineProfileSettingsHost + ' > .x-profile-settings-wrapper{top:55px!important;right:15px!important}';
        (document.head || document.documentElement).appendChild(style);
    }
    function ensureCompactEditStyle() {
        if (document.getElementById('x-compact-edit-profile-style')) return;
        const style = document.createElement('style');
        style.id = 'x-compact-edit-profile-style';
        style.textContent = '[data-x-compact-edit-profile]{display:inline-flex!important;align-items:center!important;justify-content:center!important;min-height:32px!important;height:32px!important;min-width:0!important;padding:0 10px!important;font-size:11px!important}' +
            '[data-x-compact-edit-profile] span{font-size:11px!important}' +
            '[data-x-profile-header] [data-x-compact-edit-profile]{margin-block-start:2px!important}' +
            '[data-x-compact-edit-profile]:not([data-x-profile-header] *){position:relative;inset-block-start:2px}';
        (document.head || document.documentElement).appendChild(style);
    }
    function compactModernProfileActions() {
        if (!isEnabled(userSettings.moveProfileActions)) {restoreCompactProfileActions();return;}
        for (const row of compactProfileRows.keys()) if (!row.isConnected) compactProfileRows.delete(row);
        ensureInlineProfileActionStyles();
        ensureCompactEditStyle();
        setCompactEditProfile(document.querySelector('main [data-testid="editProfileButton"], main a[href$="/settings/profile"]'));
        const header=modernXProfileHeader();
        if (!header) {compactInlineProfileActions();return;}
        setInlineProfileActions(null);
        const avatar=header.querySelector('a[href$="/photo"]');
        const top=avatar?.parentElement;
        const more=top && [...top.querySelectorAll('button[aria-haspopup="menu"]')].find(node=>node.querySelector('use[href="#icon-more-dots-hor"], [data-icon="icon-more-dots-hor"]') || /もっと|more|더 보기/i.test(node.getAttribute('aria-label') || ''));
        if (!more || more.getBoundingClientRect().width===0) return;
        const scope=header.parentElement || header;
        const message=[...scope.querySelectorAll('button[aria-label]')].find(node=>!node.closest('article, [role="dialog"]') && !top.contains(node) && /^(?:メッセージ|메시지|쪽지|Message)$/i.test(node.getAttribute('aria-label')));
        const postTo=[...scope.querySelectorAll('button[data-slot="xds-button"]')].find(node=>
            !node.closest('article, [role="dialog"]') && !top.contains(node) &&
            /^@\s*(?:ポスト|게시물|게시|포스트|post|发帖|發文)$/i.test(node.textContent.trim()));
        const blocked = !message && Boolean(postTo);
        const first = message || postTo;
        if (!first) return;
        const companion = blocked ? /ブロック解除|ブロックを解除|차단 해제|unblock|解除封鎖|取消屏蔽/i : /フォロー|팔로|Follow/i;
        let row=first.parentElement;
        while (row && row!==scope && ![...row.querySelectorAll('button')].some(node=>node!==first && companion.test((node.getAttribute('aria-label') || '')+' '+node.textContent))) row=row.parentElement;
        if (!row || row===scope || row.contains(more)) return;
        if (!compactProfileRows.has(row)) compactProfileRows.set(row,Object.fromEntries(['position','display','flex-wrap','gap','padding','margin','width','height','z-index','left','top'].map(name=>[name,row.style.getPropertyValue(name)])));
        row.setAttribute('data-x-compact-profile-actions','');
        row.toggleAttribute('data-x-compact-blocked-actions', blocked);
        message?.setAttribute('data-x-compact-message','');
        if (message && !message.querySelector('.x-compact-message-symbol')) {
            const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('class','x-compact-message-symbol');icon.setAttribute('aria-hidden','true');
            const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d','M12 3a9 9 0 0 0-9 9c0 1.8.5 3.5 1.5 5L3 21l4.4-1.2A9 9 0 1 0 12 3Zm0 2a7 7 0 1 1-3.8 12.9l-.4-.2-1.7.5.6-1.5-.3-.4A7 7 0 0 1 12 5Z');icon.appendChild(path);message.appendChild(icon);
        }
        const target=more.getBoundingClientRect(),height=Math.min(34,target.height || 34);
        const css={position:'absolute',display:'flex',flexWrap:'nowrap',gap:'5px',padding:'0px',margin:'0px',width:blocked?'146px':'118px',height:height+'px',zIndex:'25'};
        for (const [key,value] of Object.entries(css)) if (row.style[key]!==value) row.style[key]=value;
        const parent=(row.offsetParent || header).getBoundingClientRect();
        const left=target.left-parent.left-(blocked?153.5:125.5),topOffset=target.top-parent.top+(target.height-height)/2;
        for (const [key,value] of Object.entries({left:left+'px',top:topOffset+'px'})) if (row.style[key]!==value) row.style[key]=value;
        if (!document.getElementById('x-compact-profile-actions-style')) {
            const style=document.createElement('style');style.id='x-compact-profile-actions-style';
            style.textContent='[data-x-compact-profile-actions] > div:first-child{flex:0 0 32px!important;width:32px!important}' +
                '[data-x-compact-profile-actions][data-x-compact-blocked-actions] > div:first-child{flex-basis:60px!important;width:60px!important}' +
                '[data-x-compact-profile-actions] > div:not(:first-child){flex:0 0 81px!important;width:81px!important}' +
                '[data-x-compact-profile-actions] button{height:32px!important;min-height:0!important;min-width:0!important;width:100%!important;padding:0 5px!important;font-size:11px!important}' +
                '[data-x-compact-profile-actions] .inline-grid{width:81px!important;min-width:0!important;max-width:81px!important;grid-template-columns:minmax(0,1fr)!important}' +
                '[data-x-compact-profile-actions] .inline-grid > [aria-hidden="true"]{min-width:0!important;padding-left:4px!important;padding-right:4px!important;font-size:11px!important}' +
                '[data-x-compact-message] > :not(.x-compact-message-symbol){display:none!important}' +
                '.x-compact-message-symbol{display:block;width:18px;height:18px;fill:currentColor}';
            (document.head || document.documentElement).appendChild(style);
        }
    }

    let modernRelayRuntime = null;
    let modernRelayCache = {main:null, at:0, source:null};
    function modernXViewerHandle() {
        const link=document.querySelector('nav a[data-testid="AppTabBar_Profile_Link"], nav a[aria-label="プロフィール"], nav a[aria-label="프로필"], nav a[aria-label="Profile"]');
        if (!link?.getAttribute('href')) return '';
        try {return new URL(link?.getAttribute('href') || '',location.href).pathname.match(/^\/([a-z0-9_]{1,15})\/?$/i)?.[1] || '';} catch (_) {return '';}
    }
    function modernXFiber(element) {
        if (!element) return null;
        const key=Object.getOwnPropertyNames(element).find(name=>name.startsWith('__reactFiber'));
        return key ? element[key] : null;
    }
    function modernXProps(element, visit, limit = 30) {
        for (let fiber=modernXFiber(element),i=0;fiber && i<limit;fiber=fiber.return,i++) {
            try { const value=visit(fiber.memoizedProps || {},fiber); if (value !== undefined && value !== null) return value; } catch (_) {}
        }
        return null;
    }
    function modernXSource() {
        const main=document.querySelector('main');
        if (!main) return null;
        if (modernRelayCache.main===main && Date.now()-modernRelayCache.at<1500) return modernRelayCache.source;
        let source=null;
        function candidate(value) {
            const environment=value?.environment || value?.relayEnvironment || value;
            if (typeof environment?.getStore!=='function') return null;
            try {const store=environment.getStore();const result=store?.getSource?.();if (typeof result?.get==='function') {modernRelayRuntime={store,source:result,environment,router:modernRelayRuntime?.router};return result;}return null;} catch (_) {return null;}
        }
        for (const element of [main,...[...main.querySelectorAll('article, [role="tablist"], [data-navigation-stop]')].slice(0,4)]) {
            source=modernXProps(element,(props,fiber)=>{
                const router=[props.router,props.value].find(value=>typeof value?.navigate==='function' && value.options?.context?.relayEnvironment);
                let result=candidate(router?.options?.context?.relayEnvironment) || candidate(props.value) || candidate(props.environment);
                if (router && modernRelayRuntime) modernRelayRuntime.router=router;
                for (let context=fiber.dependencies?.firstContext,j=0;!result && context && j<12;context=context.next,j++) result=candidate(context.memoizedValue);
                return result;
            },70);
            if (source) break;
        }
        main.setAttribute('data-x-relay-source',source ? 'available' : 'unavailable');
        modernRelayCache={main,at:Date.now(),source};return source;
    }
    function modernXRecord(pointer) {
        if (!pointer) return null;
        const id=typeof pointer==='string' ? pointer : pointer.__ref || pointer.__id;
        return id ? modernXSource()?.get(id) || null : pointer;
    }
    function modernXRecordField(record, names) {
        if (!record) return undefined;
        for (const name of names) {
            const key=Object.keys(record).find(key=>key===name || key.startsWith(name+'('));
            if (key && record[key]!==undefined && record[key]!==null) return record[key];
        }
        return undefined;
    }
    function modernXTweetRecord(statusId) {
        const source=modernXSource();
        if (!source) return null;
        return source.get(btoa('Tweet:'+statusId)) || source.get('Tweet:'+statusId) || source.get(String(statusId)) || null;
    }
    function modernXNumericId(value) {
        const raw=String(value || '');
        if (/^\d{15,}$/.test(raw)) return raw;
        try {return atob(raw).match(/(?:^|:)\s*(\d{15,})$/)?.[1] || '';} catch (_) {return '';}
    }
    function refreshModernTimelineData() {
        if (!isNewXUi()) return;
        for (const article of document.querySelectorAll('main article[data-testid="tweet"]')) {
            if (article.querySelector('article') || article.closest('[data-slot="embedded-tweet-frame"]')) continue;
            const cell=article.closest('[data-href*="/status/"]');
            const statusId=cell?.getAttribute('data-href')?.match(/\/status\/(\d+)/)?.[1];
            if (!statusId) continue;
            const record=modernXTweetRecord(statusId);
            const legacy=modernXRecord(modernXRecordField(record,['legacy'])) || record;
            const replyName=modernXRecordField(legacy,['in_reply_to_screen_name','inReplyToScreenName']);
            const replyResult=modernXRecord(modernXRecordField(record,['reply_to_results']));
            const parent=modernXRecord(modernXRecordField(replyResult,['result'])) || replyResult;
            const parentId=modernXRecordField(legacy,['in_reply_to_status_id_str','inReplyToStatusId']) ||
                modernXRecordField(parent,['rest_id']);
            if (replyName) replyTargets.set(statusId,String(replyName).toLowerCase());
            if (parentId) replyParentIds.set(statusId,String(parentId));
            const repost=modernXProps(article,props=>props.repostId && props.repostedPostId ? {id:modernXNumericId(props.repostId),original:modernXNumericId(props.repostedPostId)} : null,40);
            if (repost?.id && repost.original) {
                try {
                    const date=new Date(Number((BigInt(repost.id)>>22n)+1288834974657n));
                    if (date.getTime()>1288834974657 && date.getTime()<Date.now()+86400000) repostTimes.set(repost.original,date);
                } catch (_) {}
            }
        }

    }

    function modernXBackgroundLocation() {
        const router=typeof resolveModernXRouter==='function'?resolveModernXRouter():null;
        const current=[router?.state?.location,router?.latestLocation].find(value=>value?.search?.['@modal']&&typeof value.pathname==='string');
        if(current) {
            const query=new URLSearchParams(Object.entries(current.search).filter(([key])=>!key.startsWith('@modal')).map(([key,value])=>[key,String(value)]));
            return {pathname:current.pathname,search:query.size?'?'+query.toString():''};
        }
        return location;
    }
    function unifiedMediaLocation() {return modernXBackgroundLocation();}
    const unifiedMediaSessions=new WeakMap();let unifiedMediaSessionSequence=0;
    function unifiedMediaViewerKey() {
        const handle=modernXViewerHandle();if(handle)return handle;
        const source=modernXSource();if(!source)return '';
        let key=unifiedMediaSessions.get(source);if(!key){key='relay-session-'+(++unifiedMediaSessionSequence);unifiedMediaSessions.set(source,key);}
        const root=source.get('client:root');
        const viewer=modernXRecordField(root,['viewer_v2','viewer']);
        return key+':'+(typeof viewer==='string'?viewer:viewer?.__ref||viewer?.__id||'current');
    }
    const unifiedMediaLastViewKey='x-unified-media-last-view-v1';
    let unifiedMediaReloadView=(()=>{try {return performance.getEntriesByType('navigation')[0]?.type==='reload'?JSON.parse(sessionStorage.getItem(unifiedMediaLastViewKey)||'null'):null;}catch(_){return null;}})();
    function unifiedMediaIntent(username) {
        const intent=window.history.state?.__xUnifiedMedia;
        if(intent?.username?.toLowerCase()===username.toLowerCase())return intent.mode;
        const saved=unifiedMediaReloadView,current=unifiedMediaLocation();
        if(saved?.username?.toLowerCase()===username.toLowerCase()&&current.pathname.toLowerCase()==='/'+username.toLowerCase()+'/media'&&saved.filter===(new URLSearchParams(current.search).get('filter')||''))return saved.mode;
        return null;
    }
    function rememberUnifiedMediaView(state) {
        try {sessionStorage.setItem(unifiedMediaLastViewKey,JSON.stringify({username:state.username,mode:state.mode,filter:new URLSearchParams(unifiedMediaLocation().search).get('filter')||''}));}catch(_){}
        unifiedMediaReloadView=null;
    }
    function planUnifiedMediaNavigation(pathname,search) {
        const match=pathname.match(/^\/([a-z0-9_]{1,15})\/media\/?$/i);
        if(!match)return {search,state:{__xUnifiedMedia:null}};
        const query=new URLSearchParams(search),mode=query.get('view')==='mixed'&&!isEnabled(userSettings.openMediaFromPhoto)?'mixed':query.get('filter')||(isEnabled(userSettings.openMediaFromPhoto)?'photo':'mixed');query.delete('view');
        if(mode==='photo'){unifiedMediaChoice=null;query.set('filter','photo');return {search:'?'+query.toString(),state:null};}
        if(mode!=='mixed'&&!(mode==='video'&&isEnabled(userSettings.videoTabGrid)))return {search,state:{__xUnifiedMedia:null}};
        query.set('filter','photo');
        const username=match[1],viewer=unifiedMediaViewerKey();
        unifiedMediaChoice={key:viewer.toLowerCase()+':'+username.toLowerCase(),mode};
        return {search:'?'+query.toString(),state:{__xUnifiedMedia:{username,mode}}};
    }
    function openUnifiedMediaViewer(pathname) {
        const background=unifiedMediaLocation();modernXSource();
        const router=typeof resolveModernXRouter==='function' ? resolveModernXRouter(true) : null;
        if(!router?.navigate||typeof router.buildLocation!=='function')return false;
        try {
            const built=router.buildLocation({to:pathname,resetScroll:false});
            if(!built?.maskedLocation||built.maskedLocation.pathname!==pathname||built.pathname!==background.pathname)return false;
            const result=router.navigate({to:pathname,resetScroll:false});
            result?.catch?.(()=>{});return true;
        }catch(_){return false;}
    }
    document.addEventListener('click',event=>{
        const tile=event.target?.closest?.('.x-unified-media-tiles > a[data-media-key]');
        if(!tile||event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return;
        event.preventDefault();event.stopImmediatePropagation();
        const pathname=new URL(tile.getAttribute('href'),location.href).pathname;
        if(!openUnifiedMediaViewer(pathname))navigate(pathname);
    },true);
    const unifiedMediaCooldowns=(()=>{try{return GM_getValue('x-unified-media-cooldowns-v1',{})||{};}catch(_){return {};}})();
    function unifiedMediaCooldownKey(state,kind) {return unifiedMediaViewerKey().toLowerCase()+':'+state.username.toLowerCase()+':'+kind;}
    function failUnifiedMediaRequest(state,kind,data,error,request) {
        data.busy=false;data.failed=true;data.failedRequest=request;data.failures=(data.failures||0)+1;
        const rate=error?.status===429||error?.response?.status===429||/429|rate.?limit|too many requests/i.test(String(error?.message||error));
        const headers=error?.response?.headers||error?.headers,raw=headers?.get?.('retry-after');
        const requested=raw&&(/^\d+(?:\.\d+)?$/.test(raw)?Date.now()+Number(raw)*1000:Date.parse(raw));
        data.retryAt=Math.max(Date.now()+(rate?Math.min(900000,60000*2**Math.min(data.failures-1,4)):5000),Number.isFinite(requested)?requested:0);data.rateLimited=rate;
        if(rate){unifiedMediaCooldowns[unifiedMediaCooldownKey(state,kind)]=data.retryAt;try{GM_setValue('x-unified-media-cooldowns-v1',unifiedMediaCooldowns);}catch(_){}}
    }

    const unifiedMediaStates=new Map();
    let unifiedMediaTemplate=null;
    let unifiedMediaOpeningTimer=null;
    function endUnifiedMediaOpening() {
        clearTimeout(unifiedMediaOpeningTimer);unifiedMediaOpeningTimer=null;
        if (document.documentElement.classList.contains('x-unified-media-opening')) document.documentElement.classList.remove('x-unified-media-opening');
    }
    function beginUnifiedMediaOpening(pathname,search='') {
        const desired=unifiedMediaChoice?.mode||unifiedMediaIntent(pathname.split('/')[1]||'')||new URLSearchParams(search).get('filter')||'photo';
        if(isEnabled(userSettings.openMediaFromPhoto)&&(desired==='photo'||desired==='mixed')){endUnifiedMediaOpening();return;}
        if (!/^\/[^/]+\/media\/?$/.test(pathname)) return;
        if (new URLSearchParams(search).get('filter')==='live') {endUnifiedMediaOpening();return;}
        rememberUnifiedMediaTemplate();
        if (!document.getElementById('x-unified-opening-style')) {
            const style=document.createElement('style');style.id='x-unified-opening-style';style.textContent='html.x-unified-media-opening main [data-cpft-timeline]{visibility:hidden!important}html.x-unified-media-opening main [role="tablist"] [role="tab"]:last-child .pe-2{position:relative;visibility:hidden!important}html.x-unified-media-opening main [role="tablist"] [role="tab"]:last-child .pe-2:after{content:var(--x-unified-opening-label);position:absolute;inset:0;display:flex;align-items:center;white-space:nowrap;visibility:visible;font:inherit}';(document.head || document.documentElement).appendChild(style);
        }
        const openingKey=unifiedMediaViewerKey().toLowerCase()+':'+pathname.split('/')[1].toLowerCase();
        const filter=unifiedMediaChoice?.key===openingKey?unifiedMediaChoice.mode:new URLSearchParams(search).get('filter'),label=filter==='photo' ? userSettings.language==='J' ? '画像' : '사진' : filter==='video' ? userSettings.language==='J' ? '動画' : '동영상' : userSettings.language==='J' ? 'メディア' : userSettings.language==='K' ? '미디어' : 'Media';
        document.documentElement.style.setProperty('--x-unified-opening-label',JSON.stringify(label));document.documentElement.classList.add('x-unified-media-opening');
        clearTimeout(unifiedMediaOpeningTimer);unifiedMediaOpeningTimer=setTimeout(endUnifiedMediaOpening,15000);
        const viewer=unifiedMediaViewerKey(),username=pathname.split('/')[1];
        if (viewer && modernXSource() && unifiedMediaTemplate?.viewer===viewer.toLowerCase()) {
            const key=viewer.toLowerCase()+':'+username.toLowerCase();let state=unifiedMediaStates.get(key);
            if (!state) {state={username,mode:filter || 'mixed',route:'',owners:new Map(),allowed:new Set()};unifiedMediaStates.set(key,state);}
            state.mode=filter||'mixed';primeUnifiedMediaSources(state,unifiedMediaTemplate.owner);if((state.mode==='mixed'||state.mode==='video'&&isEnabled(userSettings.videoTabGrid))&&!state.owners.get('video')?.failed)unifiedMediaRequest(state,'video');
        }
    }
    let unifiedMediaChoice=null;
    let unifiedMediaMigration=null;
    function rememberUnifiedMediaTemplate() {
        if (!isNewXUi()) return;
        const viewer=unifiedMediaViewerKey(),root=document.querySelector('main [data-cpft-timeline]');if (!viewer || !root) return;
        const items=modernXProps(root,props=>Array.isArray(props.items) ? props.items : null,25) || [];
        const owner=items.find(item=>item.__fragmentOwner?.node?.params)?.__fragmentOwner;
        if (owner && /^User/.test(owner.node.params.name) && owner.variables?.screenName) unifiedMediaTemplate={viewer:viewer.toLowerCase(),owner};
    }
    function requestUnifiedMediaSources(state) {
        if (!state.owners.has('media') || !state.owners.has('video')) return;
        for(const [kind,data] of state.owners) {if(state.mode==='live'||state.mode==='photo'&&kind==='video'||state.mode==='video'&&kind==='media'||data.failed)continue;unifiedMediaRequest(state,kind);}
    }
    function unifiedMediaProfile() {return unifiedMediaLocation().pathname.match(/^\/([a-z0-9_]{1,15})(?:\/(?:all|media|with_replies|reposts))?\/?$/i)?.[1] || '';}
    function unifiedMediaPointer(source, value) {return typeof value==='string' ? source.get(value) || value : value?.__ref ? source.get(value.__ref) : value?.__id ? source.get(value.__id) || value : value;}
    function unifiedMediaAt(source, value, ...path) {for (const name of path) {value=unifiedMediaPointer(source,value);value=value?.[name];}return unifiedMediaPointer(source,value);}
    function unifiedMediaAuthor(source, tweet) {
        let user=unifiedMediaAt(source,tweet,'core','user_results','result');user=unifiedMediaAt(source,user,'user') || user;
        return String(unifiedMediaAt(source,user,'core','screen_name') || unifiedMediaAt(source,user,'legacy','screen_name') || user?.screen_name || '').toLowerCase();
    }
    function unifiedMediaRepost(source,tweet) {
        for(const record of [tweet,unifiedMediaAt(source,tweet,'legacy')]) {
            if(!record)continue;
            for(const [key,value] of Object.entries(record)) if(/^(?:retweeted|reposted)_status(?:_results?)?$/.test(key)&&value) return true;
        }
        return false;
    }
    function unifiedMediaNativeRoot(root,username) {
        const match=root?.getAttribute('data-cpft-timeline')?.match(/^urt:(?:media|photos|videos):([^:]+)/i);
        return Boolean(match&&match[1].toLowerCase()===username.toLowerCase());
    }
    function unifiedMediaEntries(items, source, allowed) {
        for (const item of items) {
            const id=String(item.entry_id || '').match(/^tweet-(\d+)/)?.[1];if (id) allowed.add(id);
            const queue=[item],seen=new Set();
            for (let i=0;i<queue.length && i<35;i++) {
                const value=unifiedMediaPointer(source,queue[i]);
                const record=value?.__id && source.get(value.__id) || value;
                if (!record || typeof record!=='object' || seen.has(record)) continue;seen.add(record);
                if (record.__typename==='Tweet' && record.rest_id) {allowed.add(String(record.rest_id));continue;}
                for (const [key,child] of Object.entries(record)) {
                    if (/quoted|__fragment|__owner|core|user|media/i.test(key)) continue;
                    if (child?.__ref) queue.push(child);else if (child?.__refs) queue.push(...child.__refs.slice(0,20));
                }
            }
        }
    }
    function unifiedMediaRecords(state, source) {
        const result=[];
        for (const id of state.allowed) {
            const tweet=state.raw?.get(id) || modernXTweetRecord(id);if (!tweet || unifiedMediaAuthor(source,tweet)!==state.username.toLowerCase() || unifiedMediaRepost(source,tweet)) continue;
            const queue=[],seen=new Set(),media=[];
            for (const [key,value] of Object.entries(tweet)) if (/media|entities/i.test(key)) queue.push(value);
            const legacy=unifiedMediaAt(source,tweet,'legacy');if (legacy) for (const [key,value] of Object.entries(legacy)) if (/media|entities/i.test(key)) queue.push(value);
            for (let i=0;i<queue.length && i<90;i++) {
                let record=unifiedMediaPointer(source,queue[i]);
                if (Array.isArray(record)) {queue.push(...record);continue;}
                if (record?.__refs) {queue.push(...record.__refs.map(__ref=>({__ref})));continue;}
                if (!record || typeof record!=='object' || seen.has(record)) continue;seen.add(record);
                const url=record.media_url_https || record.media_url || record.mediaUrl || record.preview_image_url || record.thumbnail_url;
                if (typeof url==='string' && /^https:\/\/pbs\.twimg\.com\/(?:media|[^/]*video_thumb)\//.test(url) && !media.some(item=>item.url===url)) {
                    const video=/video|gif/i.test(String(record.type || record.__typename || '')) || Boolean(record.video_info) || /video_thumb\//.test(url);
                    media.push({id,username:state.username,url,video,index:media.length+1});
                }
                for (const [key,value] of Object.entries(record)) {
                    if (/user_mentions|hashtags|symbols|__fragment|__owner/i.test(key)) continue;
                    if (value?.__ref || value?.__refs || (Array.isArray(value) && /media/i.test(key))) queue.push(value);
                }
            }
            result.push(...media);
        }
        const keys=new Set(result.map(item=>item.id+':'+item.index));
        for (const [key,item] of state.dom || []) {
            if(keys.has(key)||item.username.toLowerCase()!==state.username.toLowerCase())continue;
            const tweet=state.raw?.get(item.id)||modernXTweetRecord(item.id);
            if(tweet&&(unifiedMediaRepost(source,tweet)||unifiedMediaAuthor(source,tweet)!==state.username.toLowerCase()))continue;
            result.push(item);
        }
        result.sort((a,b)=>a.id===b.id ? a.index-b.index : BigInt(a.id)>BigInt(b.id) ? -1 : 1);return result;
    }
    function unifiedMediaCapture(root,state) {
        if(!unifiedMediaNativeRoot(root,state.username))return;
        state.dom ||= new Map();
        for (const link of root.querySelectorAll('a[href*="/photo/"], a[href*="/video/"]')) {
            if (link.closest('[data-slot="embedded-tweet-frame"]')) continue;
            let match;try {match=new URL(link.getAttribute('href'),location.href).pathname.match(/^\/([^/]+)\/status\/(\d+)\/(photo|video)\/(\d+)/);} catch (_) {}
            const image=link.querySelector('img[src*="pbs.twimg.com"]');
            if (!match || match[1].toLowerCase()!==state.username.toLowerCase() || !image) continue;
            const item={id:match[2],username:state.username,url:image.src,video:match[3]==='video',index:Number(match[4])};state.dom.set(item.id+':'+item.index,item);state.allowed.add(item.id);
        }
        if (!root.getAttribute('data-cpft-timeline')?.startsWith('urt:videos:')) return;
        for (const cell of root.querySelectorAll('[data-href*="/status/"]')) {
            let match;try {match=new URL(cell.getAttribute('data-href'),location.href).pathname.match(/^\/([^/]+)\/status\/(\d+)/);} catch (_) {}
            if (!match || match[1].toLowerCase()!==state.username.toLowerCase()) continue;
            const image=[...cell.querySelectorAll('img[src*="pbs.twimg.com"]')].find(node=>!node.closest('[data-slot="embedded-tweet-frame"]') && /\/(?:media|[^/]*video_thumb)\//.test(node.src));
            const url=cell.querySelector('video[poster]')?.poster || image?.src;if (!url) continue;
            const item={id:match[2],username:state.username,url,video:true,index:1};state.dom.set(item.id+':1',item);state.allowed.add(item.id);
        }
    }
    function unifiedMediaCursor(value) {
        const queue=[value],seen=new Set();let cursor='';
        for (let i=0;i<queue.length && i<12000;i++) {
            const item=queue[i];if (!item || typeof item!=='object' || seen.has(item)) continue;seen.add(item);
            if (/bottom/i.test(item.cursor_type || item.cursorType || '') && typeof (item.value || item.cursor)==='string') cursor=item.value || item.cursor;
            if (typeof item.end_cursor==='string') cursor=item.end_cursor;
            if (typeof item.bottom_cursor==='string') cursor=item.bottom_cursor;
            for (const [key,child] of Object.entries(item)) if (!key.startsWith('__') && child && typeof child==='object') queue.push(child);
        }
        return cursor;
    }
    function primeUnifiedMediaSources(state, owner) {
        if (!owner?.node?.params || !owner.variables) return;
        for (const [kind,name,id] of [['media','UserPhotoTimeline','8fWo3H2pJot75JeGY2eV4A'],['video','UserVideoTimeline','zhC60nNt1F0GPYrKbCsvKg']]) {
            if (state.owners.has(kind)) continue;
            const native=owner.node.params.name===name;
            const node=native ? owner.node : {...owner.node,params:{...owner.node.params,id,name,operationKind:'query',text:null}};
            const retryAt=unifiedMediaCooldowns[unifiedMediaCooldownKey(state,kind)]||0;
            state.owners.set(kind,{owner:{...owner,node,variables:{...owner.variables,screenName:state.username,cursor:null}},raw:true,busy:false,cursor:null,primed:false,failed:retryAt>Date.now(),retryAt,rateLimited:retryAt>Date.now(),failures:retryAt>Date.now()?1:0,failedRequest:{more:false,cursor:null}});
        }
    }
    function collectUnifiedMediaPayload(state,payload) {
        state.raw ||= new Map();const queue=[payload],seen=new Set();
        for (let i=0;i<queue.length && i<12000;i++) {
            const item=queue[i];if (!item || typeof item!=='object' || seen.has(item)) continue;seen.add(item);
            if (item.__typename==='Tweet' && /^\d+$/.test(String(item.rest_id || ''))) {const id=String(item.rest_id);state.allowed.add(id);state.raw.set(id,item);}
            for (const [key,value] of Object.entries(item)) if (!/quoted|__fragment|__owner/.test(key) && value && typeof value==='object') queue.push(value);
        }
    }
    function unifiedMediaRequest(state,kind,more=false) {
        const data=state.owners.get(kind),environment=modernRelayRuntime?.environment,retry=Boolean(data?.failed);
        if(retry&&Date.now()<(data.retryAt||0))return;
        if(retry)more=data.failedRequest?.more||false;
        if(!data||data.busy||(more&&data.done)||(!more&&data.primed&&!retry)||(data.raw?typeof environment?.getNetwork!=='function':typeof environment?.execute!=='function'))return;
        if(more&&!data.cursor&&!retry)return;
        const cursor=retry?data.failedRequest?.cursor:more?data.cursor:data.owner.variables.cursor||null;
        const variables={...data.owner.variables,cursor};
        const request={...data.owner,variables,identifier:String(data.owner.node.params.id||data.owner.node.params.name)+JSON.stringify(variables),cacheConfig:{...data.owner.cacheConfig,force:true}};
        const operation={request,fragment:{dataID:'client:root',node:request.node.fragment,variables,owner:request},root:{dataID:'client:root',node:request.node.operation,variables},variables};
        data.busy=true;data.primed=true;data.failed=false;
        const failed=error=>failUnifiedMediaRequest(state,kind,data,error,{more,cursor});
        try {
            const observable=data.raw?environment.getNetwork().execute(request.node.params,variables,request.cacheConfig):environment.execute({operation});
            observable.subscribe({next(payload){
                if(payload?.errors?.length){failed(new Error(payload.errors.map(error=>error.message||error.code||'Query failed').join('; ')));if(!payload.data)return;}
                const next=unifiedMediaCursor(payload);if(next)data.cursor=next;
                collectUnifiedMediaPayload(state,payload);
                queueMicrotask(()=>{if(unifiedMediaLocation().pathname.toLowerCase()==='/'+state.username.toLowerCase()+'/media')refreshUnifiedMedia();});
            },error:failed,complete(){data.busy=false;if(!data.failed){data.failures=0;data.retryAt=0;data.rateLimited=false;if(more&&data.cursor===cursor)data.done=true;delete unifiedMediaCooldowns[unifiedMediaCooldownKey(state,kind)];}}});
        }catch(error){failed(error);}
    }
    function unifiedMediaModeTab() {return [...document.querySelectorAll('main [role="tablist"] [role="tab"]')].at(-1) || null;}
    function autoLoadUnifiedMedia(state,panel) {
        if (!panel.isConnected || unifiedMediaLocation().pathname.toLowerCase()!=='/'+state.username.toLowerCase()+'/media') return;
        if ([...state.owners.values()].some(data=>data.busy)) return;
        const sentinel=panel.querySelector('.x-unified-media-sentinel');if (!sentinel || sentinel.getBoundingClientRect().top>window.innerHeight+600) return;
        for (const [kind,data] of state.owners) if ((state.mode==='mixed' || state.mode==='photo' && kind==='media' || state.mode==='video' && kind==='video') && data.cursor && !data.done && !data.failed) unifiedMediaRequest(state,kind,true);
    }
    function unifiedMediaRender(state, root, source) {
        rememberUnifiedMediaView(state);
        let panel=root.parentElement.querySelector(':scope > .x-unified-media-panel');
        if (!panel) {panel=document.createElement('div');panel.className='x-unified-media-panel';root.parentElement.insertBefore(panel,root);}
        root.setAttribute('data-x-unified-native','');root.parentElement.setAttribute('data-x-unified-host','');
        endUnifiedMediaOpening();
        const available=unifiedMediaRecords(state,source).filter(media=>state.mode==='photo' ? !media.video : state.mode==='video' ? media.video : true),counts=new Map(),seenPosts=new Set();
        for (const item of available) counts.set(item.id,(counts.get(item.id) || 0)+1);
        const records=available.filter(media=>{if (seenPosts.has(media.id)) return false;seenPosts.add(media.id);return true;});
        const ready=state.owners.has('media') && state.owners.has('video');
        if (!ready) {
            const text=state.selectionFailed ? userSettings.language==='J' ? 'メディアを取得できませんでした。ページを再読み込みしてください。' : userSettings.language==='K' ? '미디어를 가져오지 못했습니다. 페이지를 새로고침해 주세요.' : 'Media could not be loaded. Please reload the page.' : userSettings.language==='J' ? 'メディアを読み込んでいます…' : userSettings.language==='K' ? '미디어를 불러오는 중입니다…' : 'Loading media…';if (panel.textContent!==text) panel.textContent=text;return;
        }
        let grid=panel.querySelector('.x-unified-media-tiles');
        if (!grid) {panel.textContent='';grid=document.createElement('div');grid.className='x-unified-media-tiles';panel.appendChild(grid);}
        const existing=new Map([...grid.children].map(node=>[node.dataset.mediaKey,node]));let anchor=grid.firstElementChild;
        const wanted=new Set();
        for (const media of records) {
            const key=media.id+':'+media.index;wanted.add(key);let tile=existing.get(key);
            if (!tile) {
                tile=document.createElement('a');tile.dataset.mediaKey=key;tile.setAttribute('data-testid','tweetPhoto');tile.href='/'+media.username+'/status/'+media.id+'/'+(media.video ? 'video/' : 'photo/')+media.index;
                const image=document.createElement('img');image.src=media.url;image.alt=media.video ? 'Video' : 'Photo';image.loading='lazy';tile.appendChild(image);
                if (media.video) {const label=document.createElement('span');label.className='x-unified-video-label';label.textContent='▶';tile.appendChild(label);}
            }
            let stack=tile.querySelector('.x-unified-stack-badge');
            if ((counts.get(media.id) || 0)>1) {
                if (!stack) {stack=document.createElementNS('http://www.w3.org/2000/svg','svg');stack.setAttribute('viewBox','0 0 24 24');stack.setAttribute('aria-hidden','true');stack.setAttribute('class','x-unified-stack-badge');stack.innerHTML='<path d="M2 8.5C2 7.12 3.12 6 4.5 6h11C16.88 6 18 7.12 18 8.5v11c0 1.38-1.12 2.5-2.5 2.5h-11C3.12 22 2 20.88 2 19.5v-11zM19.5 4c.28 0 .5.22.5.5v13.45c1.14-.23 2-1.24 2-2.45v-11C22 3.12 20.88 2 19.5 2h-11c-1.21 0-2.22.86-2.45 2H19.5z"/>';tile.appendChild(stack);}
            } else stack?.remove();
            if (tile!==anchor) grid.insertBefore(tile,anchor);anchor=tile.nextElementSibling;
        }
        for (const [key,node] of existing) if (!wanted.has(key)) node.remove();
        let button=panel.querySelector('.x-unified-media-more');
        if (!button) {button=document.createElement('button');button.type='button';button.className='x-unified-media-more';button.addEventListener('click',()=>{const retrying=[...state.owners.values()].some(data=>data.failed);for(const [kind,data] of state.owners){if(retrying){if(data.failed)unifiedMediaRequest(state,kind);}else unifiedMediaRequest(state,kind,true);}});panel.appendChild(button);}
        let sentinel=panel.querySelector('.x-unified-media-sentinel');
        if (!sentinel) {
            sentinel=document.createElement('div');sentinel.className='x-unified-media-sentinel';sentinel.setAttribute('aria-hidden','true');sentinel.style.height='1px';panel.appendChild(sentinel);
            if (typeof IntersectionObserver==='function') {const observer=new IntersectionObserver(entries=>{if (!panel.isConnected) {observer.disconnect();return;}if (entries.some(entry=>entry.isIntersecting)) autoLoadUnifiedMedia(state,panel);},{rootMargin:'600px'});observer.observe(sentinel);}
        }
        const failedSources=[...state.owners.values()].filter(data=>data.failed),failed=failedSources.length>0;
        const wait=failed?Math.max(0,Math.ceil((Math.min(...failedSources.map(data=>data.retryAt||0))-Date.now())/1000)):0;
        let notice=panel.querySelector('.x-unified-media-notice');
        if(failed){
            if(!notice){notice=document.createElement('p');notice.className='x-unified-media-notice';panel.appendChild(notice);}
            const rate=failedSources.some(data=>data.rateLimited);
            const message=rate?(userSettings.language==='J'?'Xの取得制限（HTTP 429）で未取得のメディアがあります。解除時刻は不明です。時間をおいて手動で再試行してください。':userSettings.language==='K'?'X의 조회 제한(HTTP 429)으로 일부 미디어를 가져오지 못했습니다. 해제 시각은 확인되지 않았습니다. 잠시 후 수동으로 다시 시도해 주세요.':'Some media could not be loaded due to X rate limits (HTTP 429). The reset time is unknown. Try again later.'):(userSettings.language==='J'?'一部のメディアを取得できませんでした。時間をおいて再試行してください。':userSettings.language==='K'?'일부 미디어를 가져오지 못했습니다. 잠시 후 다시 시도해 주세요.':'Some media could not be loaded. Please try again later.');
            if(notice.textContent!==message)notice.textContent=message;
        }else notice?.remove();
        const text=failed?(userSettings.language==='J'?'もう一度読み込む':userSettings.language==='K'?'다시 불러오기':'Try again'):(userSettings.language==='J'?'さらに読み込む':userSettings.language==='K'?'더 불러오기':'Load more');
        if(button.textContent!==text)button.textContent=text;
        const title=wait>0?(userSettings.language==='J'?'連続取得を避けるため、一時的に待機しています。':userSettings.language==='K'?'연속 요청을 줄이기 위해 잠시 대기하고 있습니다.':'Waiting briefly to avoid repeated requests.'):'';
        if(button.title!==title)button.title=title;

        button.style.display=failed ? '' : 'none';
        button.disabled=wait>0 || [...state.owners.values()].some(data=>data.busy) || (!failed && ![...state.owners.values()].some(data=>data.cursor && !data.done));
        if (!records.length) grid.setAttribute('data-x-media-empty','');else grid.removeAttribute('data-x-media-empty');
        if (!state.autoScheduled) {state.autoScheduled=true;setTimeout(()=>{state.autoScheduled=false;autoLoadUnifiedMedia(state,panel);},80);}
    }
    function refreshNativePhotosOnly(username,viewer) {
        if(!username||!isEnabled(userSettings.openMediaFromPhoto)||!isNewXUi()||!/^\/[^/]+\/media\/?$/.test(unifiedMediaLocation().pathname))return false;
        const key=viewer.toLowerCase()+':'+username.toLowerCase(),choice=unifiedMediaChoice?.key===key?unifiedMediaChoice.mode:null;
        const mode=choice||unifiedMediaIntent(username)||new URLSearchParams(unifiedMediaLocation().search).get('filter')||'photo';
        if(mode!=='photo'&&mode!=='mixed')return false;
        endUnifiedMediaOpening();
        const roots=[...document.querySelectorAll('[data-x-unified-native]')],photoReady=[...document.querySelectorAll('[data-cpft-timeline]')].some(root=>/^urt:(?:photos|media):/i.test(root.getAttribute('data-cpft-timeline')||''));
        if(!photoReady&&roots.some(root=>root.getAttribute('data-cpft-timeline')?.startsWith('urt:videos:')))return true;
        for(const root of roots)root.removeAttribute('data-x-unified-native');
        for(const host of document.querySelectorAll('[data-x-unified-host]'))host.removeAttribute('data-x-unified-host');
        for(const panel of document.querySelectorAll('.x-unified-media-panel'))panel.remove();
        const tab=unifiedMediaModeTab(),menu=tab&&[...document.querySelectorAll('[role="menu"]')].find(item=>item.getAttribute('aria-labelledby')===tab.id);
        menu?.querySelector('.x-unified-media-choice')?.remove();updateUnifiedLiveMenu(menu);
        const old=unifiedMediaStates.get(key);if(old){old.mode='photo';old.route=unifiedMediaLocation().pathname+unifiedMediaLocation().search;}
        unifiedMediaChoice=null;return true;
    }

    let legacyMediaView;

    function refreshLegacyMediaLayout(username, route) {
        const filter = new URLSearchParams(route.search).get('filter');
        const enabled = username && !isNewXUi() && /^\/[^/]+\/media\/?$/.test(route.pathname);
        const videos = enabled && filter === 'video' && isEnabled(userSettings.videoTabGrid);
        const column = videos && document.querySelector('[data-testid="primaryColumn"]');
        const cells = column ? [...column.querySelectorAll('[data-testid="cellInnerDiv"]')] : [];
        const mediaCell = cells.find(cell => cell.querySelector('article[data-testid="tweet"] [data-testid="videoPlayer"]'));
        const root = mediaCell?.parentElement || (legacyMediaView?.root.isConnected && legacyMediaView.filter === filter &&
            legacyMediaView.profile === username && videos ? legacyMediaView.root : null);
        if (legacyMediaView && (!root || legacyMediaView.root !== root || legacyMediaView.filter !== filter || legacyMediaView.profile !== username)) {
            legacyMediaView.root.removeAttribute('data-x-legacy-media-layout');
            legacyMediaView.panel.remove();
            legacyMediaView = null;
        }
        if (!root) return;
        if (!document.getElementById('x-legacy-media-layout-style')) {
            const style = document.createElement('style');
            style.id = 'x-legacy-media-layout-style';
            style.textContent = '[data-x-legacy-media-layout="videos"]{position:absolute!important;width:100%;min-height:0!important;height:0!important;overflow:hidden!important;visibility:hidden!important;pointer-events:none!important}' +
                '.x-legacy-media-panel{position:relative}.x-legacy-media-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}' +
                '.x-legacy-media-grid a{display:block;position:relative;aspect-ratio:1;overflow:hidden}.x-legacy-media-grid img{width:100%;height:100%;object-fit:cover}' +
                '.x-legacy-media-grid span{position:absolute;left:6px;bottom:6px;color:white;background:#000a;border-radius:4px;padding:2px 5px}';
            (document.head || document.documentElement).appendChild(style);
        }
        if (!legacyMediaView) {
            const panel = document.createElement('div');
            panel.className = 'x-legacy-media-panel';
            const grid = document.createElement('div');
            grid.className = 'x-legacy-media-grid';
            panel.appendChild(grid);
            root.before(panel);
            const view = {root, panel, grid, filter, profile: username, entries: new Set()};
            legacyMediaView = view;
        }
        const view = legacyMediaView;
        for (const article of root.querySelectorAll('article[data-testid="tweet"]')) {
            const link = article.querySelector('a[href*="/status/"] > time')?.closest('a');
            const video = article.querySelector('[data-testid="videoPlayer"] video[poster]');
            if (!link || !video?.poster || view.entries.has(link.href)) continue;
            const tile = document.createElement('a');
            tile.href = link.href;
            const image = document.createElement('img');
            image.src = video.poster;
            image.alt = video.getAttribute('aria-label') || 'Video';
            image.loading = 'lazy';
            const badge = document.createElement('span');
            badge.textContent = '▶';
            badge.setAttribute('aria-hidden', 'true');
            tile.append(image, badge);
            view.entries.add(link.href);
            view.grid.appendChild(tile);
        }
        if (view.entries.size && root.getAttribute('data-x-legacy-media-layout') !== 'videos') root.setAttribute('data-x-legacy-media-layout', 'videos');
    }

    let photoFeed;
    let photoFeedSession;
    const photoFeedsByProfile = new Map();
    const pendingPhotoPages = [];

    function resetPhotoFeedCache() {
        releasePhotoCardPanel();
        photoFeed = null;
        photoCardReturn = null;
        pendingPhotoPages.length = 0;
        photoFeedsByProfile.clear();
    }

    function syncPhotoFeedSession() {
        const session = document.cookie.match(/(?:^|;\s*)twid=([^;]+)/)?.[1] || '';
        if (photoFeedSession !== undefined && photoFeedSession !== session) resetPhotoFeedCache();
        photoFeedSession = session;
    }

    function getPhotoFeed(profile) {
        const key = profile.toLowerCase();
        const saved = photoFeedsByProfile.get(key);
        if (saved) {
            photoFeedsByProfile.delete(key);
            photoFeedsByProfile.set(key,saved);
        }
        return saved;
    }
    let photoCardTemplate;
    let photoCardPanel;
    let photoCardReturn;
    let photoCardRefreshQueued = false;

    function schedulePhotoCardRefresh() {
        if (photoCardRefreshQueued || !photoCardTemplate ||
            (!photoFeed?.posts.size && !photoFeedsByProfile.size && !pendingPhotoPages.length) ||
            !/\/media\/?$/.test(location.pathname) ||
            new URLSearchParams(location.search).get('filter') !== 'photo') return;
        photoCardRefreshQueued = true;
        queueMicrotask(() => {
            photoCardRefreshQueued = false;
            refreshPhotoCardPanel();
        });
    }

    window.addEventListener('popstate', schedulePhotoCardRefresh);

    function rememberPhotoCardPosition(event) {
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        const view = photoCardPanel;
        const shell = event.target?.closest?.('[data-x-photo-card-id]');
        if (!view || !shell || !view.cards.contains(shell) || !photoFeedProfile()) return;
        photoCardReturn = {
            profile:view.profile, id:shell.dataset.xPhotoCardId, top:shell.getBoundingClientRect().top,
            scrollY:window.scrollY, visited:false
        };
    }

    document.addEventListener('pointerdown', rememberPhotoCardPosition, true);
    document.addEventListener('click', event => {
        if (event.detail === 0) rememberPhotoCardPosition(event);
    }, true);

    function restorePhotoCardPosition(view) {
        const saved = photoCardReturn;
        if (!saved?.visited || saved.profile !== view.profile) return;
        photoCardReturn = null;
        const controller = new AbortController();
        view.restoreController = controller;
        const cancel = () => controller.abort();
        for (const event of ['wheel','touchstart','pointerdown','keydown']) {
            window.addEventListener(event,cancel,{capture:true,passive:true,once:true,signal:controller.signal});
        }

        const deadline = performance.now() + 1200;
        function align() {
            if (controller.signal.aborted) return;
            if (view !== photoCardPanel || photoFeedProfile() !== saved.profile) {
                cancel();
                return;
            }
            const shell = view.cards.querySelector('[data-x-photo-card-id="' + saved.id + '"]');
            if (shell?.querySelector('article') && shell.offsetHeight > 0) {
                const difference = shell.getBoundingClientRect().top - saved.top;
                if (Math.abs(difference) >= 1) window.scrollBy({top:difference,behavior:'instant'});
            } else if (performance.now() >= deadline) {
                window.scrollTo({top:saved.scrollY,behavior:'instant'});
            }
            if (performance.now() < deadline) requestAnimationFrame(align);
            else cancel();
        }
        requestAnimationFrame(align);
    }

    function ensurePhotoCardStyle() {
        if (document.getElementById('x-photo-card-style')) return;
        const style = document.createElement('style');
        style.id = 'x-photo-card-style';
        style.textContent = '[data-x-photo-card-pending]{visibility:hidden!important;pointer-events:none!important}' +
            '[data-x-photo-card-grid]{display:none!important}';
        (document.head || document.documentElement).appendChild(style);
    }

    function photoFeedProfile() {
        if (!isEnabled(userSettings.photoTabTimeline)) return '';
        if (!photoFeed && !photoCardPanel && !/\/media\/?$/.test(location.pathname)) return '';
        const route = unifiedMediaLocation();
        if (new URLSearchParams(route.search).get('filter') !== 'photo') return '';
        return route.pathname.match(/^\/([a-z0-9_]{1,15})\/media\/?$/i)?.[1] || '';
    }

    function isPhotoFeedStatus(feed, route = unifiedMediaLocation()) {
        const id = route.pathname.match(/^\/[^/]+\/status\/(\d+)(?:\/|$)/)?.[1];
        return Boolean(id && feed?.posts.has(id));
    }

    function isPhotoFeedRequest(url) {
        try {
            const request = new URL(url, location.href);
            return request.origin === location.origin &&
                /^\/i\/api\/graphql\/[^/]+\/(?:UserMedia|UserPhotos|UserPhotoTimeline)$/.test(request.pathname);
        } catch (_) { return false; }
    }

    function parsePhotoFeedPage(json) {
        const timeline = json?.data?.user?.result?.timeline?.timeline;
        if (timeline?.metadata?.scribeConfig?.page !== 'profilePhoto') return null;
        const photos = new Map();
        let cursor = '';
        for (const instruction of timeline.instructions || []) {
            const entries = [...(instruction.entries || [])];
            if (instruction.moduleItems?.length) entries.push({content:{items:instruction.moduleItems}});
            for (const entry of entries) {
                if (entry.content?.cursorType === 'Bottom') cursor = entry.content.value || '';
                for (const item of getTimelineEntryItemContents(entry)) {
                    const tweet = getTimelineItemTweet(item);
                    const id = String(tweet?.rest_id || tweet?.legacy?.id_str || '');
                    if (id && tweet.legacy?.extended_entities?.media?.some(media => media.type === 'photo')) photos.set(id,item);
                }
            }
        }
        return {photos,cursor};
    }

    function appendPhotoFeedPage(profile, url, options, page, requestedCursor) {
        if (photoFeed?.profile !== profile) {
            photoFeed = getPhotoFeed(profile) || {profile, posts:new Map(), visited:new Set(), emptyPages:0};
        }
        photoFeedsByProfile.set(profile.toLowerCase(),photoFeed);
        if (photoFeedsByProfile.size > 3) photoFeedsByProfile.delete(photoFeedsByProfile.keys().next().value);
        if (options) photoFeed.request = {url,options};
        if (requestedCursor) photoFeed.visited.add(requestedCursor);
        for (const [id,item] of page.photos) if (!photoFeed.posts.has(id)) photoFeed.posts.set(id,item);
        photoFeed.cursor = photoFeed.visited.has(page.cursor) ? '' : page.cursor;
        if (!requestedCursor) schedulePhotoCardRefresh();
    }

    function getPhotoFeedRequestUser(url) {
        try {
            const variables = new URL(url,location.href).searchParams.get('variables');
            return String(JSON.parse(variables || '{}').userId || '');
        } catch (_) { return ''; }
    }

    function shouldCaptureNativePhotoPage(url) {
        if (!isEnabled(userSettings.photoTabTimeline) || !isPhotoFeedRequest(url)) return false;
        if (!photoCardPanel || photoCardPanel.panel.hidden || !photoFeed?.request ||
            photoCardPanel.profile !== photoFeedProfile()) return true;
        const user = getPhotoFeedRequestUser(url);
        return !user || user !== getPhotoFeedRequestUser(photoFeed.request.url);
    }

    function acceptPhotoFeedPage(profile, url, options, json, requestedCursor) {
        if (options && !shouldCaptureNativePhotoPage(url)) return false;
        if (!isEnabled(userSettings.photoTabTimeline)) return false;
        syncPhotoFeedSession();
        const page = parsePhotoFeedPage(json);
        if (!page) return false;
        const current = unifiedMediaProfile();
        const sameProfile = profile && profile.toLowerCase() === current.toLowerCase();
        if (sameProfile || (profile && photoFeed?.profile === profile && isPhotoFeedStatus(photoFeed))) {
            appendPhotoFeedPage(profile,url,options,page,requestedCursor);
            return true;
        }
        if (!options || !page.photos.size) return false;
        pendingPhotoPages.push({url,options,page});
        if (pendingPhotoPages.length > 8) pendingPhotoPages.shift();
        schedulePhotoCardRefresh();
        return true;
    }

    function attachPendingPhotoPages(profile, grid) {
        if (!grid || !pendingPhotoPages.length) return;
        const visible = new Set();
        for (const link of grid.querySelectorAll('li[id*="-profile-photo-grid-"] a[href*="/photo/"]')) {
            const match = link.pathname.match(/^\/([^/]+)\/status\/(\d+)\/photo\//);
            if (match?.[1].toLowerCase() === profile.toLowerCase()) visible.add(match[2]);
        }
        for (let i = 0; i < pendingPhotoPages.length;) {
            const {url,options,page} = pendingPhotoPages[i];
            if (![...page.photos.keys()].some(id => visible.has(id))) {
                i++;
                continue;
            }
            pendingPhotoPages.splice(i,1);
            appendPhotoFeedPage(profile,url,options,page);
        }
    }

    function rememberPhotoCardTemplate() {
        if (photoCardTemplate) return;
        const article = document.querySelector('main article[data-testid="tweet"]');
        for (let fiber = getMentionFiber(article), n = 0; fiber && n < 60; fiber = fiber.return,n++) {
            if (!fiber.memoizedProps?.tweetId || typeof fiber.type === 'string') continue;
            const tag = findMentionReactElementTag(fiber);
            if (!tag) continue;
            const props = {withActions:true,withActionsDisabled:false};
            for (const key of ['withInlineMedia','withCardLinks','withSocialContext','tweetContext','tweetTextSize','displayBlocked']) {
                if (key in fiber.memoizedProps) props[key] = fiber.memoizedProps[key];
            }
            photoCardTemplate = {tag,type:fiber.type,props};
        }
    }

    function releasePhotoCardPanel() {
        const view = photoCardPanel;
        if (!view) return;
        photoCardPanel = null;
        view.grid.removeAttribute('data-x-photo-card-grid');
        view.grid.removeAttribute('data-x-photo-card-pending');
        clearTimeout(view.pendingTimer);
        view.restoreController?.abort();
        view.renderObserver?.disconnect();
        view.observer?.disconnect();
        if (view.onScroll) window.removeEventListener('scroll',view.onScroll);
        cancelAnimationFrame(view.pageFrame);
        view.panel.remove();
        if (view.host.render === view.render) {
            view.host.render = view.original;
            if (view.host._reactInternals?.return) view.host.forceUpdate();
        }
    }

    async function loadPhotoFeedPage(view) {
        const feed = photoFeed;
        const cursor = feed?.cursor;
        if (photoCardPanel !== view || feed?.profile !== photoFeedProfile() || !feed.request ||
            !cursor || feed.busy || feed.failed || feed.visited.has(cursor)) return;
        if (feed.lastPageScroll !== undefined && window.scrollY < feed.lastPageScroll + 48) return;
        feed.lastPageScroll = window.scrollY;
        const previousCount = feed.posts.size;
        feed.busy = true;
        try {
            const url = new URL(feed.request.url,location.href);
            const variables = JSON.parse(url.searchParams.get('variables') || '{}');
            if (!variables.userId) throw new Error('Missing profile ID');
            url.searchParams.set('variables', JSON.stringify({...variables,cursor}));
            const response = await RepostFetch.call(pageWindow,url.href,feed.request.options);
            if (!response.ok || !acceptPhotoFeedPage(feed.profile,url.href,null,await response.json(),cursor)) feed.failed = true;
        } catch (_) { feed.failed = true; }
        finally { feed.busy = false; }
        if (photoCardPanel !== view) return;
        if (feed.posts.size !== previousCount) feed.emptyPages = 0;
        else if (!feed.failed && ++feed.emptyPages <= 3) feed.lastPageScroll = undefined;
        refreshPhotoCardPanel();
        if (photoCardPanel === view && !view.panel.hidden && feed.lastPageScroll === undefined &&
            feed.cursor && !feed.failed && view.sentinel.getBoundingClientRect().top < innerHeight + 450) loadPhotoFeedPage(view);
    }

    function refreshPhotoCardPanel() {
        if (!isEnabled(userSettings.photoTabTimeline) && photoFeedsByProfile.size) resetPhotoFeedCache();
        if (photoFeedsByProfile.size) syncPhotoFeedSession();
        const profile = photoFeedProfile();
        if (profile && photoFeed?.profile.toLowerCase() !== profile.toLowerCase()) {
            photoFeed = getPhotoFeed(profile) || null;
        }
        const viewingPhoto = isEnabled(userSettings.photoTabTimeline) && isPhotoFeedStatus(photoFeed);
        if (viewingPhoto && photoCardReturn?.profile === photoFeed.profile) photoCardReturn.visited = true;
        if (photoCardPanel && (!photoCardPanel.grid.isConnected ||
            (!viewingPhoto && photoCardPanel.profile !== profile))) releasePhotoCardPanel();
        if (!profile) {
            rememberPhotoCardTemplate();
            if (!viewingPhoto && photoFeed?.profile.toLowerCase() !== unifiedMediaProfile().toLowerCase()) photoFeed = null;
            if (!viewingPhoto) photoCardReturn = null;
            return false;
        }
        if (!photoCardTemplate) return false;
        const tile = photoCardPanel ? null :
            document.querySelector('[data-testid="primaryColumn"] li[id*="-profile-photo-grid-"]');
        const grid = photoCardPanel?.grid || tile?.closest('[data-testid="cellInnerDiv"]')?.parentElement;
        if (!grid?.parentElement) return false;
        if (!photoCardPanel) attachPendingPhotoPages(profile,grid);
        if (photoFeed?.profile !== profile || !photoFeed.posts.size) return false;
        if (!photoCardPanel) {
            const store = findNativeMentionStore(tile);
            let host;
            for (let fiber = getMentionFiber(grid), depth = 0; fiber && depth < 35; fiber = fiber.return, depth++) {
                const instance = fiber.stateNode;
                if (typeof instance?.render === 'function' && typeof instance.forceUpdate === 'function' &&
                    instance._reactInternals?.return) {host = instance; break;}
            }
            if (!host || !store) return false;
            ensurePhotoCardStyle();
            grid.setAttribute('data-x-photo-card-pending', '');
            const panel = document.createElement('div');
            panel.hidden = true;
            const cards = document.createElement('div');
            const sentinel = document.createElement('div');
            sentinel.style.height = '1px';
            panel.append(cards,sentinel);
            grid.before(panel);
            const view = {profile,grid,panel,cards,sentinel,host,store,original:host.render,portals:[],ids:new Set(),feed:null,postCount:-1};
            view.render = function (...args) {
                const result = view.original.apply(this,args);
                return view.portals.length ? [result,...view.portals] : result;
            };
            photoCardPanel = view;
            host.render = view.render;
            view.renderObserver = new MutationObserver(() => {
                if (view !== photoCardPanel || !view.cards.querySelector('article[data-testid="tweet"]')) return;
                view.renderObserver.disconnect();
                refreshPhotoCardPanel();
            });
            view.renderObserver.observe(cards, {childList:true,subtree:true});
            view.pendingTimer = setTimeout(() => {
                if (view === photoCardPanel && view.panel.hidden) grid.removeAttribute('data-x-photo-card-pending');
            }, 3500);
            view.onScroll = () => {
                const last = photoFeed?.lastPageScroll;
                if (view.pageFrame || view.panel.hidden || !photoFeed?.cursor || photoFeed.busy || photoFeed.failed ||
                    (last !== undefined && window.scrollY < last + 48)) return;
                view.pageFrame = requestAnimationFrame(() => {
                    view.pageFrame = 0;
                    if (view === photoCardPanel && view.sentinel.getBoundingClientRect().top < innerHeight + 450) loadPhotoFeedPage(view);
                });
            };
            window.addEventListener('scroll',view.onScroll,{passive:true});
            if (typeof IntersectionObserver === 'function') {
                view.observer = new IntersectionObserver(entries => {
                    if (entries.some(entry => entry.isIntersecting)) loadPhotoFeedPage(view);
                },{rootMargin:'450px'});
                view.observer.observe(sentinel);
            }
        }
        const view = photoCardPanel;
        const feedChanged = view.feed !== photoFeed || view.postCount !== photoFeed.posts.size;
        const fresh = feedChanged ? [...photoFeed.posts].filter(([id]) => !view.ids.has(id)) : [];
        if (feedChanged) {
            view.feed = photoFeed;
            view.postCount = photoFeed.posts.size;
        }
        if (fresh.length) {
            const entries = fresh.map(([,itemContent]) => ({content:{itemContent}}));
            hydrateStandaloneOriginals({data:{user:{result:{timeline:{timeline:{instructions:[{entries}]}}}}}},profile,view.store,true);
            const tweets = view.store.getState()?.entities?.tweets?.entities || {};
            const previousCount = view.ids.size;
            for (const [id] of fresh) {
                if (!tweets[id]) continue;
                const shell = document.createElement('div');
                shell.dataset.xPhotoCardId = id;
                const metrics = tweets[id].legacy || tweets[id];
                for (const [key,value] of [['xPhotoCardQuotes',metrics.quote_count],['xPhotoCardLikes',metrics.favorite_count]]) {
                    if (typeof value === 'number' && Number.isFinite(value)) shell.dataset[key] = String(value);
                }
                shell.style.borderBottom = '1px solid var(--x-border-color, #2f3336)';
                view.cards.appendChild(shell);
                view.ids.add(id);
                view.portals.push({
                    $$typeof:Symbol.for('react.portal'),key:'x-photo-card-'+id,containerInfo:shell,implementation:null,
                    children:{$$typeof:photoCardTemplate.tag,type:photoCardTemplate.type,key:id,ref:null,
                        props:{...photoCardTemplate.props,tweetId:id},_owner:null}
                });
            }
            if (view.ids.size !== previousCount) view.host.forceUpdate();
        }
        if (view.panel.hidden) {
            if (!view.cards.querySelector('article[data-testid="tweet"]')) return false;
            clearTimeout(view.pendingTimer);
            view.renderObserver?.disconnect();
            view.panel.hidden = false;
            grid.setAttribute('data-x-photo-card-grid', '');
            grid.removeAttribute('data-x-photo-card-pending');
        }
        restorePhotoCardPosition(view);
        if ((feedChanged || !view.observer) && photoFeed.cursor && !photoFeed.busy && !photoFeed.failed &&
            view.sentinel.getBoundingClientRect().top < innerHeight + 450) loadPhotoFeedPage(view);
        return true;
    }

    function refreshUnifiedMedia() {
        updateLegacyLiveMenu();
        const photoCardsReady = refreshPhotoCardPanel();
        const username = unifiedMediaProfile();
        refreshLegacyMediaLayout(username, unifiedMediaLocation());
        if (photoCardsReady) return;
        const viewer = unifiedMediaViewerKey();
        if(username&&viewer&&isNewXUi()&&/^\/[^/]+\/media\/?$/.test(unifiedMediaLocation().pathname)&&!new URLSearchParams(unifiedMediaLocation().search).has('filter')){
            const key=viewer.toLowerCase()+':'+username.toLowerCase();if(unifiedMediaMigration!==key){const plan=planUnifiedMediaNavigation(unifiedMediaLocation().pathname,unifiedMediaLocation().search);if(modernXRouterNavigate(unifiedMediaLocation().pathname,plan.search,plan.state,true)){unifiedMediaMigration=key;beginUnifiedMediaOpening(unifiedMediaLocation().pathname,plan.search);}}
        }
        if(refreshNativePhotosOnly(username,viewer))return;
        if (!username || !viewer || !isNewXUi() || !/^\/[^/]+\/media\/?$/.test(unifiedMediaLocation().pathname)) {
            const previousMedia=[...document.querySelectorAll('[data-x-unified-native]')].filter(root=>username&&unifiedMediaNativeRoot(root,username));
            const allReady=username&&[...document.querySelectorAll('[data-cpft-timeline]')].some(root=>root.getAttribute('data-cpft-timeline').toLowerCase()==='urt:profile-all:'+username.toLowerCase());
            if(username&&viewer&&isNewXUi()&&/^\/[^/]+\/all\/?$/.test(unifiedMediaLocation().pathname)&&previousMedia.length&&!allReady) return;
            for (const root of document.querySelectorAll('[data-x-unified-native]')) root.removeAttribute('data-x-unified-native');
            for (const host of document.querySelectorAll('[data-x-unified-host]')) host.removeAttribute('data-x-unified-host');
            for (const panel of document.querySelectorAll('.x-unified-media-panel')) panel.remove();
            document.documentElement.classList.remove('x-unified-media-auto');
            if (!username || !viewer || !isNewXUi()) {endUnifiedMediaOpening();return;}
            rememberUnifiedMediaTemplate();
        }
        if (!document.getElementById('x-unified-media-style')) {
            const style=document.createElement('style');style.id='x-unified-media-style';
            style.textContent='html.x-unified-media-auto [role="menu"]{visibility:hidden!important}[data-x-unified-host]{position:relative}[data-x-unified-native]{position:absolute!important;top:0!important;left:0!important;width:100%!important;height:100vh!important;overflow:hidden!important;visibility:hidden!important;pointer-events:none!important;contain:strict}.x-unified-media-panel{padding:4px 0;min-height:120px;text-align:center;color:var(--x-fg-secondary,#71767b)}.x-unified-media-tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}.x-unified-media-tiles>a{display:block;position:relative;aspect-ratio:1;overflow:hidden}.x-unified-media-tiles img{width:100%;height:100%;object-fit:cover}.x-unified-stack-badge{position:absolute;bottom:6px;right:6px;width:22px;height:22px;fill:#fff;filter:drop-shadow(0 1px 2px #000d) drop-shadow(0 0 1px #0009);pointer-events:none}.x-unified-video-label{position:absolute;left:6px;bottom:6px;background:#000a;color:#fff;border-radius:4px;padding:2px 5px;font:12px sans-serif}.x-unified-media-more{margin:14px auto;padding:7px 16px;border:1px solid currentColor;border-radius:20px;background:transparent;color:inherit;font:12px sans-serif;cursor:pointer}';
            (document.head || document.documentElement).appendChild(style);
        }
        const key=viewer.toLowerCase()+':'+username.toLowerCase();let state=unifiedMediaStates.get(key);
        const route=unifiedMediaLocation().pathname+unifiedMediaLocation().search;
        if (!state) {state={username,mode:'mixed',route:'',owners:new Map(),allowed:new Set(),opening:null};unifiedMediaStates.set(key,state);}
        if (state.route!==route||unifiedMediaChoice?.key===key) {state.route=route;if (!(state.waitingKind && state.mode==='mixed')) state.mode=(unifiedMediaChoice?.key===key?unifiedMediaChoice.mode:null)||unifiedMediaIntent(username)||new URLSearchParams(unifiedMediaLocation().search).get('filter')||'mixed';unifiedMediaChoice=null;}
        if(isEnabled(userSettings.openMediaFromPhoto)&&state.mode==='mixed')state.mode='photo';
        const tab=unifiedMediaModeTab(),menu=tab && [...document.querySelectorAll('[role="menu"]')].find(node=>node.getAttribute('aria-labelledby')===tab.id);
        if (['mixed','photo','video'].includes(state.mode) && /^\/[^/]+\/media\/?$/.test(unifiedMediaLocation().pathname)) {
            const label=tab?.querySelector('.pe-2'),text=state.mode==='photo' ? userSettings.language==='J' ? '画像' : userSettings.language==='K' ? '사진' : 'Photos' : state.mode==='video' ? userSettings.language==='J' ? '動画' : userSettings.language==='K' ? '동영상' : 'Videos' : userSettings.language==='J' ? 'メディア' : userSettings.language==='K' ? '미디어' : 'Media';
            if (label && label.textContent!==text) label.textContent=text;
        }
        updateUnifiedLiveMenu(menu);
        if(menu&&isEnabled(userSettings.openMediaFromPhoto))menu.querySelector('.x-unified-media-choice')?.remove();
        if (menu && !isEnabled(userSettings.openMediaFromPhoto) && !menu.querySelector('.x-unified-media-choice')) {
            const source=[...menu.querySelectorAll('[role="menuitemradio"]')].find(node=>/^(?:動画|Videos?|동영상)$/i.test(node.textContent.trim()));
            if (source) {
                const item=source.cloneNode(true);item.removeAttribute('id');item.classList.add('x-unified-media-choice');item.setAttribute('aria-checked',String(state.mode==='mixed'));item.setAttribute('data-checked',String(state.mode==='mixed'));
                const label=[...item.querySelectorAll('span')].find(node=>!node.children.length && node.textContent.trim());if (label) label.textContent=userSettings.language==='J' ? 'メディア' : userSettings.language==='K' ? '미디어' : 'Media';
                item.querySelectorAll('svg').forEach(node=>node.style.visibility=state.mode==='mixed' ? '' : 'hidden');
                item.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();state.mode='mixed';unifiedMediaChoice={key,mode:'mixed'};item.closest('[role="menu"]')?.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));navigate('/'+username+'/media','?view=mixed');});source.parentElement.insertBefore(item,source);
            }
        }
        if (!/^\/[^/]+\/media\/?$/.test(unifiedMediaLocation().pathname)) return;
        discoverModernTimelines();const root=document.querySelector('main [data-cpft-timeline]');
        if(state.mode==='live'||state.mode==='photo'&&isEnabled(userSettings.openMediaFromPhoto)||state.mode==='video'&&!isEnabled(userSettings.videoTabGrid)) {
            if(root?.hasAttribute('data-x-unified-native')&&(state.mode==='video'&&!root.getAttribute('data-cpft-timeline')?.startsWith('urt:videos:')||state.mode==='photo'&&root.getAttribute('data-cpft-timeline')?.startsWith('urt:videos:')))return;
            endUnifiedMediaOpening();root?.removeAttribute('data-x-unified-native');root?.parentElement?.removeAttribute('data-x-unified-host');root?.parentElement?.querySelector(':scope > .x-unified-media-panel')?.remove();return;
        }
        const source=modernXSource();
        if (source && unifiedMediaTemplate?.viewer===viewer.toLowerCase()) primeUnifiedMediaSources(state,unifiedMediaTemplate.owner);
        if (!root || !source || !unifiedMediaNativeRoot(root,state.username)) return;
        const items=modernXProps(root,props=>Array.isArray(props.items) ? props.items : null,20) || [];
        unifiedMediaEntries(items,source,state.allowed);
        unifiedMediaCapture(root,state);
        const owner=items.find(item=>item.__fragmentOwner?.node?.params)?.__fragmentOwner;
        if (owner && /Media|Photo|Video/.test(owner.node.params.name)) {
            const kind=/Video/.test(owner.node.params.name) ? 'video' : 'media',old=state.owners.get(kind);
            if(!old)state.owners.set(kind,{owner,raw:true,busy:false,cursor:null,primed:true,nativeAdopted:true});else if(!old.busy&&!old.nativeAdopted){old.owner=owner;old.raw=true;old.primed=true;old.failed=false;old.nativeAdopted=true;}
        }
        if (state.mode!=='live') primeUnifiedMediaSources(state,owner);
        if (state.mode==='live') {
            endUnifiedMediaOpening();
            root.removeAttribute('data-x-unified-native');root.parentElement.removeAttribute('data-x-unified-host');root.parentElement.querySelector(':scope > .x-unified-media-panel')?.remove();return;
        }
        unifiedMediaRender(state,root,source);
        requestUnifiedMediaSources(state);
    }
    document.addEventListener('click',event=>{
        const link=event.target?.closest?.('a[href]');if (link) {try {if (!/^\/[^/]+\/media\/?$/.test(new URL(link.getAttribute('href'),location.href).pathname)) endUnifiedMediaOpening();} catch (_) {}}
        const item=event.target?.closest?.('[role="menuitemradio"]');if (!item || item.classList.contains('x-unified-media-choice')) return;
        const username=unifiedMediaProfile(),viewer=unifiedMediaViewerKey(),tab=unifiedMediaModeTab();if (!username || !viewer || item.closest('[role="menu"]')?.getAttribute('aria-labelledby')!==tab?.id) return;
        const key=viewer.toLowerCase()+':'+username.toLowerCase(),state=unifiedMediaStates.get(key);if (state?.opening) return;
        const text=item.textContent.trim(),mode=/^(?:動画|Videos?|동영상)$/i.test(text) ? 'video' : /^(?:画像|写真|Photos?|Images?|사진|이미지)$/i.test(text) ? 'photo' : 'live';
        if(mode==='video'&&isEnabled(userSettings.videoTabGrid)){event.preventDefault();event.stopImmediatePropagation();item.closest('[role="menu"]')?.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));navigate('/'+username+'/media','?filter=video');return;}
        try{window.history.replaceState({...window.history.state,__xUnifiedMedia:null},'',location.href);}catch(_){}
        unifiedMediaChoice={key,mode};if (state) {state.mode=mode;state.waitingKind=null;}
    },true);

    function modernXProfileHeader() {
        const main = document.querySelector('main');
        if (!main?.querySelector('[data-slot="xds-button"], [data-cpft-timeline]')) return null;
        const title = main.querySelector('h1');
        if (!title || title.closest('article')) return null;
        let candidate = null;
        for (let host = title.parentElement; host && host !== main; host = host.parentElement) {
            if (host.querySelector('[role="tablist"], article')) return candidate;
            if (host.querySelector('a[href$="/photo"] img[alt^="@"]')) candidate = host;
        }
        return candidate;
    }

    function applyModernXStructure() {
        discoverModernTimelines();
        const main = document.querySelector('main');
        if (!main?.querySelector('[data-slot="xds-button"], [data-cpft-timeline]')) return false;
        if (!main.hasAttribute('data-testid')) main.setAttribute('data-testid', 'primaryColumn');
        const header = modernXProfileHeader();
        if (header) {
            header.setAttribute('data-x-profile-header', '');
            const name = header.querySelector('h1')?.parentElement?.parentElement;
            if (name && !name.hasAttribute('data-testid')) name.setAttribute('data-testid', 'UserName');
            const description = [...header.querySelectorAll('div.whitespace-pre-wrap')].find(node => !node.closest('[data-testid="UserName"]'));
            if (description) description.setAttribute('data-testid', 'UserDescription');
        }
        for (const article of main.querySelectorAll('article')) {
            if (article.querySelector('article')) { article.removeAttribute('data-testid'); continue; }
            if (article.closest('[data-slot="embedded-tweet-frame"]')) continue;
            const cell = article.closest('[data-navigation-stop][data-href]') || article.parentElement;
            if (!cell) continue;
            cell.setAttribute('data-testid', 'cellInnerDiv');
            if (location.pathname.startsWith('/notifications')) continue;
            article.setAttribute('data-testid', 'tweet');
            const text = [...article.querySelectorAll('div.whitespace-pre-wrap')].find(node => !node.closest('[data-slot="embedded-tweet-frame"]') && node.hasAttribute('lang')) ||
                [...article.querySelectorAll('div.whitespace-pre-wrap')].find(node => !node.closest('[data-slot="embedded-tweet-frame"]') && !/^(?:返信先|Replying to|답글 대상)[:：]/i.test(node.textContent.trim()));
            if (text) text.setAttribute('data-testid', 'tweetText');
            const name = article.querySelector('.x-middot-group') || article.querySelector('[data-anchor-to-hovered-child]');
            if (name) name.setAttribute('data-testid', 'User-Name');
            const more = [...article.querySelectorAll('button[aria-haspopup="menu"]')].find(node=>!node.closest('[data-engagement-action], [data-slot="embedded-tweet-frame"]') && (node.querySelector('use[href="#icon-more-dots-hor"]') || /もっと|more|더 보기/i.test(node.getAttribute('aria-label') || '')));
            if (more) more.setAttribute('data-testid','caret');
            const status = [...article.querySelectorAll('a[href*="/status/"]')].find(link => {
                if (link.closest('[data-slot="embedded-tweet-frame"]')) return false;
                try { return /^\/[^/]+\/status\/\d+\/?$/.test(new URL(link.getAttribute('href'), location.href).pathname); } catch (_) { return false; }
            });
            if (status && !status.querySelector('time')) {
                const marker = document.createElement('time'); marker.setAttribute('datetime', ''); marker.hidden = true; status.appendChild(marker);
            }
            const icon = [...cell.querySelectorAll('svg[data-icon^="icon-repost"]')].find(node => !node.closest('[data-engagement-action], [data-slot="embedded-tweet-frame"]'));
            let social = icon?.closest('div');
            while (social && social !== cell && !social.querySelector('a[href]')) social = social.parentElement;
            if (social?.contains(article)) social = null;
            if (social) social.setAttribute('data-testid', 'socialContext');
            const reply = [...article.querySelectorAll('div')].find(node => /^(?:返信先|Replying to|답글 대상)[:：]?\s/.test(node.textContent.trim()) && node.querySelector('a[href]') && !node.querySelector('div'));
            if (reply) reply.setAttribute('data-x-reply-context', '');
        }
        for (const menu of document.querySelectorAll('[role="menu"]')) {
            for (const item of menu.querySelectorAll('[role="menuitem"]')) {
                if (item.hasAttribute('data-testid') || item.matches('[class*="x-custom-extras"]')) continue;
                const text = item.textContent.trim();
                let testId = '';
                if (/^(?:リポストを取り消す|リツイートを取り消す|Undo repost|Undo Retweet|재게시 취소|리트윗 취소)$/i.test(text)) testId = 'unretweetConfirm';
                else if (/^(?:リポスト|リツイート|Repost|Retweet|재게시|리트윗)$/i.test(text)) testId = 'retweetConfirm';
                else if (/@[a-z0-9_]+/i.test(text) && /ミュートを解除|Unmute|뮤트 해제/i.test(text)) testId = 'unmute';
                else if (/@[a-z0-9_]+/i.test(text) && /ミュート|Mute|뮤트/i.test(text)) testId = 'mute';
                else if (/@[a-z0-9_]+/i.test(text) && /ブロック解除|Unblock|차단 해제/i.test(text)) testId = 'unblock';
                else if (/@[a-z0-9_]+/i.test(text) && /ブロック|Block|차단/i.test(text)) testId = 'block';
                if (testId) item.setAttribute('data-testid', testId);
            }
        }
        return true;
    }

    function positionModernXShortcuts() {
        const header = modernXProfileHeader();
        const wrapper = document.querySelector('.x-profile-shortcut-wrapper');
        const following = header && [...header.querySelectorAll('a[href]')].find(link => {
            try { return /^\/[^/]+\/following\/?$/.test(new URL(link.getAttribute('href'), location.href).pathname); } catch (_) { return false; }
        });
        if (!wrapper?.parentElement || !following) return;
        const host = wrapper.parentElement.getBoundingClientRect(), stats = following.getBoundingClientRect();
        const edge = header.getBoundingClientRect();
        const values = {position: 'absolute', top: (stats.top + stats.height / 2 - host.top - 11) + 'px', right: (host.right - edge.right + 8) + 'px', bottom: 'auto'};
        for (const [key, value] of Object.entries(values)) if (wrapper.style[key] !== value) wrapper.style[key] = value;
    }

    function alignAllSettingsButton() {
        const wrapper = document.querySelector('.x-profile-settings-wrapper');
        const button = wrapper?.querySelector('.x-profile-settings-button');
        const peer = document.querySelector('.x-custom-extras-settings-button');
        if (!button || !peer) return false;
        const target = peer.getBoundingClientRect(), current = button.getBoundingClientRect();
        const top = Number.parseFloat(wrapper.style.top);
        const right = Number.parseFloat(wrapper.style.right);
        if (!target.height || !current.height || !Number.isFinite(top) || !Number.isFinite(right)) return false;
        const vertical = target.top + target.height / 2 - current.top - current.height / 2;
        const horizontal = current.left - target.right - 5;
        if (Math.abs(vertical) >= 0.5) wrapper.style.top = (Math.round((top + vertical) * 10) / 10) + 'px';
        if (Math.abs(horizontal) >= 0.5) wrapper.style.right = (Math.round((right + horizontal) * 10) / 10) + 'px';
        return true;
    }

    function positionModernXControls() {
        compactModernProfileActions();
        positionModernXShortcuts();
        const header = modernXProfileHeader();
        const row = header?.querySelector('a[href$="/photo"]')?.parentElement;
        if (!row || !header.contains(row)) {
            const wrapper = document.querySelector('.x-profile-settings-wrapper');
            if (!wrapper?.parentElement?.matches(inlineProfileSettingsHost)) alignAllSettingsButton();
            return;
        }
        if (row.style.paddingBottom !== '28px') row.style.paddingBottom = '28px';

        if (!document.getElementById('x-modern-profile-settings-style')) {
            const style = document.createElement('style');
            style.id = 'x-modern-profile-settings-style';
            style.textContent = '[data-x-profile-header] :is(.x-profile-settings-wrapper,.x-custom-extras-settings-wrapper,#x-private-profile-anchor)[data-x-positioned-profile-setting]' +
                '{top:var(--x-profile-settings-top,auto)!important;right:var(--x-profile-settings-right,auto)!important}';
            (document.head || document.documentElement).appendChild(style);
        }

        const rect = row.getBoundingClientRect();
        const actionsBottom = rect.top + (Number.parseFloat(getComputedStyle(row).paddingTop) || 0) + 36;
        for (const [selector, right, offset] of [
            ['.x-custom-extras-settings-wrapper', 35, 7],
            ['#x-private-profile-anchor', 72, 7],
            ['.x-profile-settings-wrapper', 8, 5],
        ]) {
            const wrapper = header.querySelector(selector);
            if (!wrapper?.parentElement) continue;
            const host = wrapper.parentElement.getBoundingClientRect();
            const top = Math.round((actionsBottom - host.top + offset) * 10) / 10 + 'px';
            const inset = Math.round((host.right - rect.right + right) * 10) / 10 + 'px';
            if (wrapper.style.getPropertyValue('--x-profile-settings-top') !== top) wrapper.style.setProperty('--x-profile-settings-top', top);
            if (wrapper.style.getPropertyValue('--x-profile-settings-right') !== inset) wrapper.style.setProperty('--x-profile-settings-right', inset);
            if (!wrapper.hasAttribute('data-x-positioned-profile-setting')) wrapper.setAttribute('data-x-positioned-profile-setting', '');
        }
    }

    function isNewXUi() {
        const main = document.querySelector('main');
        return Boolean(main && (
            main.classList.contains('max-w-[602px]') ||
            main.querySelector(
                '[data-navigation-stop], [data-engagement-action], ' +
                '[data-pinned-timeline], [data-slot="xds-button"]'
            )
        ));
    }

    function applyNewXUiCompatibility() {
        const main = document.querySelector('main');
        if (!isNewXUi() || !main) return false;

        document.documentElement.classList.add('x-new-ui-compat');
        main.setAttribute('data-testid', 'primaryColumn');

        for (const article of main.querySelectorAll('article')) {
            if (article.querySelector('article') || article.closest('[data-slot="embedded-tweet-frame"]')) continue;
            article.setAttribute('data-testid', 'tweet');
            const cell = article.closest(
                '[role="link"][data-href*="/status/"]'
            ) || article.parentElement;
            if (cell) cell.setAttribute('data-testid', 'cellInnerDiv');

            const avatarLink = Array.from(article.querySelectorAll(
                'a[href] img[alt^="@"]'
            )).map(img => img.closest('a')).find(link =>
                link && !link.closest('[data-slot="embedded-tweet-frame"]')
            );
            if (avatarLink) {
                avatarLink.setAttribute('data-testid', 'Tweet-User-Avatar');
                const username = String(
                    avatarLink.querySelector('img[alt^="@"]')
                        ?.getAttribute('alt') || ''
                ).replace(/^@/, '');
                if (username) {
                    avatarLink.setAttribute(
                        'data-testid',
                        'UserAvatar-Container-' + username
                    );
                }
            }

            const nameGroup = Array.from(article.querySelectorAll(
                '.x-middot-group'
            )).find(node =>
                !node.closest('[data-slot="embedded-tweet-frame"]')
            );
            if (nameGroup) nameGroup.setAttribute('data-testid', 'User-Name');

            const tweetText = Array.from(article.querySelectorAll(
                '[data-testid="tweetText"], .whitespace-pre-wrap.wrap-break-word'
            )).find(node =>
                !node.closest('[data-slot="embedded-tweet-frame"]')
            );
            if (tweetText) tweetText.setAttribute('data-testid', 'tweetText');

            const statusLink = Array.from(article.querySelectorAll(
                'a[href*="/status/"]'
            )).find(link =>
                /^\/[^/]+\/status\/\d+\/?$/.test(
                    link.getAttribute('href') || ''
                ) && !link.closest('[data-slot="embedded-tweet-frame"]')
            );
            if (statusLink && !statusLink.querySelector('time[datetime]')) {
                const marker = document.createElement('time');
                marker.setAttribute('datetime', '');
                marker.hidden = true;
                marker.className = 'x-new-ui-status-marker';
                statusLink.appendChild(marker);
            }

            for (const action of article.querySelectorAll(
                '[data-engagement-action]'
            )) {
                const type = action.getAttribute('data-engagement-action');
                const control = action.matches('button, a')
                    ? action
                    : action.querySelector('button, a');
                if (!control || ![
                    'reply', 'retweet', 'like', 'bookmark', 'share'
                ].includes(type)) continue;
                const pressed = control.getAttribute('aria-pressed') === 'true';
                control.setAttribute(
                    'data-testid',
                    pressed && type === 'retweet' ? 'unretweet' :
                        pressed && type === 'like' ? 'unlike' : type
                );
                const count = control.querySelector('.x-animated-count-visual');
                if (count) {
                    count.setAttribute(
                        'data-testid', 'app-text-transition-container'
                    );
                }
            }

            const repostIcon = Array.from(article.querySelectorAll(
                'use[href="#icon-repost"]'
            )).find(icon => !icon.closest('[data-engagement-action]'));
            if (repostIcon) {
                let context = repostIcon.closest('div');
                while (
                    context && context !== article &&
                    !context.querySelector('a[href]')
                ) {
                    context = context.parentElement;
                }
                if (context && context !== article) {
                    context.setAttribute('data-testid', 'socialContext');
                }
            }
        }

        for (const photo of main.querySelectorAll(
            'a[href*="/photo/"] img[src*="pbs.twimg.com/media"]'
        )) {
            const host = photo.closest('a[href*="/photo/"]');
            if (host) host.setAttribute('data-testid', 'tweetPhoto');
        }

        const nav = document.querySelector('nav');
        if (nav) {
            const profileLink = Array.from(nav.querySelectorAll('a[href]'))
                .find(link => {
                    const match = String(link.getAttribute('href') || '')
                        .match(/^\/([A-Za-z0-9_]{1,15})\/?$/);
                    return Boolean(match) && !new Set([
                        'home', 'explore', 'notifications', 'messages',
                        'compose', 'search', 'settings', 'bookmarks',
                        'jobs', 'communities', 'i'
                    ]).has(match[1].toLowerCase());
                });
            if (profileLink) {
                profileLink.setAttribute(
                    'data-testid', 'AppTabBar_Profile_Link'
                );
            }
        }

        return true;
    }

    // ============================================================
    // Base settings
    // ============================================================

    const excludedPaths = new Set([
        'home',
        'explore',
        'notifications',
        'messages',
        'i',
        'search',
        'settings',
        'logout',
        'compose',
        'jobs',
        'communities',
        'follower_requests',
        'bookmarks',
        'lists',
        'topics',
        'premium',
        'verified',
        'connect_people',
        'display',
        'login',
        'signup',
        'account',
        'about',
        'help',
        'tos',
        'privacy',
        'download',
        'intent',
        'share',
        'hashtag',
        'events',
        'moments',
        'analytics',
        'ads',
        'publish',
        'spaces',
        'subscriptions',
        'monetization',
        'professional'
    ]);

    function isProfileUsername(value) {
        const username = String(value || '');

        return (
            /^[A-Za-z0-9_]{1,15}$/.test(username) &&
            !excludedPaths.has(username.toLowerCase())
        );
    }

    // ============================================================
    // Direct profile entry (new tab / new window)
    // ============================================================

    function redirectDirectProfileEntryToAll() {
        if (
            String(GM_getValue(
                'openProfileFromAll',
                DEFAULT_OPEN_PROFILE_FROM_ALL
            )).toUpperCase() !== 'O'
        ) {
            return false;
        }

        const parts =
            location.pathname
                .split('/')
                .filter(Boolean);

        if (parts.length !== 1) {
            return false;
        }

        const username = parts[0];

        if (!isProfileUsername(username)) {
            return false;
        }

        location.replace(
            location.origin +
            '/' + username + '/all' +
            location.search +
            location.hash
        );

        return true;
    }

    // ============================================================
    if (redirectDirectProfileEntryToAll()) {
        return;
    }

    function redirectDirectMediaEntryToPhoto() {
        if (!/^\/[^/]+\/media\/?$/.test(location.pathname)) {
            return false;
        }

        const params = new URLSearchParams(location.search);

        if (
            params.has('filter') ||
            String(GM_getValue(
                'openMediaFromPhoto',
                DEFAULT_OPEN_MEDIA_FROM_PHOTO
            )).toUpperCase() !== 'O'
        ) {
            return false;
        }

        params.set('filter', 'photo');
        location.replace(
            location.origin +
            location.pathname +
            '?' + params.toString() +
            location.hash
        );

        return true;
    }

    // ============================================================
    function scheduleLegacyMediaEntry() {
        if (!/^\/[^/]+\/media\/?$/.test(location.pathname)) return;
        let attempts=0;
        const check=()=>{
            if (isNewXUi() || !/^\/[^/]+\/media\/?$/.test(location.pathname)) return;
            const main=document.querySelector('[data-testid="primaryColumn"]');
            if (main?.querySelector('[data-testid="UserName"], [data-testid="UserDescription"]')) {redirectDirectMediaEntryToPhoto();return;}
            if (++attempts<50) setTimeout(check,100);
        };
        if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',check,{once:true});else queueMicrotask(check);
    }
    scheduleLegacyMediaEntry();

    const accentColors = {
        1: '#1d9bf0',
        2: '#ffd400',
        3: '#f91880',
        4: '#7856ff',
        5: '#ff7a00',
        6: '#00ba7c'
    };

    const pressedBrightness = {
        1: 1.25,
        2: 1.10,
        3: 1.80,
        4: 1.42,
        5: 1.38,
        6: 1.24
    };

    // ============================================================
    // Saved settings
    // ============================================================

    function normalizeOnOff(value, fallback) {
        const normalized = String(value).toUpperCase();

        if (normalized === 'O' || normalized === 'X') {
            return normalized;
        }

        return fallback;
    }

    function normalizeLanguage(value) {
        const normalized =
            String(value).toUpperCase();

        return [
            'J',
            'E',
            'K',
            'SC',
            'TC'
        ].includes(normalized)
            ? normalized
            : 'E';
    }

    function normalizeColorTheme(value) {
        const number = Number(value);

        return number >= 1 && number <= 6
            ? number
            : DEFAULT_BUTTON_COLOR_THEME;
    }

    let userSettings = {
        photoTabTimeline:normalizeOnOff(GM_getValue('photoTabTimeline','X'),'X'),
        videoTabGrid:normalizeOnOff(GM_getValue('videoTabGrid',DEFAULT_VIDEO_TAB_GRID),DEFAULT_VIDEO_TAB_GRID),
        hideLiveStreams:normalizeOnOff(GM_getValue('hideLiveStreams',DEFAULT_HIDE_LIVE_STREAMS),DEFAULT_HIDE_LIVE_STREAMS),
        moveProfileActions:normalizeOnOff(GM_getValue('moveProfileActions',DEFAULT_MOVE_PROFILE_ACTIONS),DEFAULT_MOVE_PROFILE_ACTIONS),
        openProfileFromAll: normalizeOnOff(
            GM_getValue(
                'openProfileFromAll',
                DEFAULT_OPEN_PROFILE_FROM_ALL
            ),
            DEFAULT_OPEN_PROFILE_FROM_ALL
        ),

        openMediaFromPhoto: normalizeOnOff(
            GM_getValue(
                'openMediaFromPhoto',
                DEFAULT_OPEN_MEDIA_FROM_PHOTO
            ),
            DEFAULT_OPEN_MEDIA_FROM_PHOTO
        ),

        hideOtherMentionsInAll: normalizeOnOff(
            GM_getValue(
                'hideOtherMentionsInAll',
                DEFAULT_HIDE_OTHER_MENTIONS_IN_ALL
            ),
            DEFAULT_HIDE_OTHER_MENTIONS_IN_ALL
        ),

        hideFollowedMentionsInAll: normalizeOnOff(
            GM_getValue(
                'hideFollowedMentionsInAll',
                DEFAULT_HIDE_FOLLOWED_MENTIONS_IN_ALL
            ),
            DEFAULT_HIDE_FOLLOWED_MENTIONS_IN_ALL
        ),

        showHiddenReplyMarker: normalizeOnOff(
            GM_getValue(
                'showHiddenReplyMarker',
                DEFAULT_SHOW_HIDDEN_REPLY_MARKER
            ),
            DEFAULT_SHOW_HIDDEN_REPLY_MARKER
        ),

        hideUnfollowedMentionsInHome: normalizeOnOff(
            GM_getValue(
                'hideUnfollowedMentionsInHome',
                DEFAULT_HIDE_UNFOLLOWED_MENTIONS_IN_HOME
            ),
            DEFAULT_HIDE_UNFOLLOWED_MENTIONS_IN_HOME
        ),

        showMediaButtons: normalizeOnOff(
            GM_getValue(
                'showMediaButtons',
                DEFAULT_SHOW_MEDIA_BUTTONS
            ),
            DEFAULT_SHOW_MEDIA_BUTTONS
        ),

        showLikesButton: normalizeOnOff(
            GM_getValue(
                'showLikesButton',
                DEFAULT_SHOW_LIKES_BUTTON
            ),
            DEFAULT_SHOW_LIKES_BUTTON
        ),

        language: normalizeLanguage(
            GM_getValue(
                'buttonLanguage',
                DEFAULT_MEDIA_BUTTON_LANGUAGE
            )
        ),

        colorTheme: normalizeColorTheme(
            GM_getValue(
                'buttonColorTheme',
                DEFAULT_BUTTON_COLOR_THEME
            )
        ),

        showRepostTimestamp: normalizeOnOff(
            GM_getValue(
                'showRepostTimestamp',
                DEFAULT_SHOW_REPOST_TIMESTAMP
            ),
            DEFAULT_SHOW_REPOST_TIMESTAMP
        ),

        revertMediaCarousel: normalizeOnOff(
            GM_getValue(
                'revertMediaCarousel',
                DEFAULT_REVERT_MEDIA_CAROUSEL
            ),
            DEFAULT_REVERT_MEDIA_CAROUSEL
        )
    };

    function isEnabled(value) {
        return String(value).toUpperCase() === 'O';
    }

    function getAccentColor() {
        return (
            accentColors[userSettings.colorTheme] ||
            accentColors[1]
        );
    }

    function getPressedBrightness() {
        return (
            pressedBrightness[userSettings.colorTheme] ||
            1.25
        );
    }

    function saveUserSettings(nextSettings) {
        nextSettings.photoTabTimeline=normalizeOnOff(nextSettings.photoTabTimeline,userSettings.photoTabTimeline);
        GM_setValue('photoTabTimeline',nextSettings.photoTabTimeline);
        nextSettings.videoTabGrid=normalizeOnOff(nextSettings.videoTabGrid,userSettings.videoTabGrid);
        nextSettings.hideLiveStreams=normalizeOnOff(nextSettings.hideLiveStreams,userSettings.hideLiveStreams);
        GM_setValue('videoTabGrid',nextSettings.videoTabGrid);GM_setValue('hideLiveStreams',nextSettings.hideLiveStreams);
        document.documentElement.toggleAttribute('data-x-hide-live-menu', isEnabled(nextSettings.hideLiveStreams));
        nextSettings.moveProfileActions=normalizeOnOff(nextSettings.moveProfileActions,userSettings.moveProfileActions);
        GM_setValue('moveProfileActions',nextSettings.moveProfileActions);
        userSettings = {
            photoTabTimeline:nextSettings.photoTabTimeline,
            videoTabGrid:nextSettings.videoTabGrid,hideLiveStreams:nextSettings.hideLiveStreams,
            moveProfileActions:nextSettings.moveProfileActions,
            openProfileFromAll: normalizeOnOff(
                nextSettings.openProfileFromAll,
                DEFAULT_OPEN_PROFILE_FROM_ALL
            ),

            openMediaFromPhoto: normalizeOnOff(
                nextSettings.openMediaFromPhoto,
                DEFAULT_OPEN_MEDIA_FROM_PHOTO
            ),

            hideOtherMentionsInAll: normalizeOnOff(
                nextSettings.hideOtherMentionsInAll,
                DEFAULT_HIDE_OTHER_MENTIONS_IN_ALL
            ),

            hideFollowedMentionsInAll: normalizeOnOff(
                nextSettings.hideFollowedMentionsInAll,
                DEFAULT_HIDE_FOLLOWED_MENTIONS_IN_ALL
            ),

            showHiddenReplyMarker: normalizeOnOff(
                nextSettings.showHiddenReplyMarker,
                DEFAULT_SHOW_HIDDEN_REPLY_MARKER
            ),

            hideUnfollowedMentionsInHome: normalizeOnOff(
                nextSettings.hideUnfollowedMentionsInHome,
                DEFAULT_HIDE_UNFOLLOWED_MENTIONS_IN_HOME
            ),

            showMediaButtons: normalizeOnOff(
                nextSettings.showMediaButtons,
                DEFAULT_SHOW_MEDIA_BUTTONS
            ),

            showLikesButton: normalizeOnOff(
                nextSettings.showLikesButton,
                DEFAULT_SHOW_LIKES_BUTTON
            ),

            language: normalizeLanguage(
                nextSettings.language
            ),

            colorTheme: normalizeColorTheme(
                nextSettings.colorTheme
            ),
            showRepostTimestamp: normalizeOnOff(
                nextSettings.showRepostTimestamp,
                DEFAULT_SHOW_REPOST_TIMESTAMP
            ),
            revertMediaCarousel: normalizeOnOff(
                nextSettings.revertMediaCarousel,
                DEFAULT_REVERT_MEDIA_CAROUSEL
            )
        };

        publishAllProfilePreference();
        GM_setValue(
            'openProfileFromAll',
            userSettings.openProfileFromAll
        );

        GM_setValue(
            'openMediaFromPhoto',
            userSettings.openMediaFromPhoto
        );

        GM_setValue(
            'hideOtherMentionsInAll',
            userSettings.hideOtherMentionsInAll
        );

        GM_setValue(
            'hideFollowedMentionsInAll',
            userSettings.hideFollowedMentionsInAll
        );

        GM_setValue(
            'showHiddenReplyMarker',
            userSettings.showHiddenReplyMarker
        );

        GM_setValue(
            'hideUnfollowedMentionsInHome',
            userSettings.hideUnfollowedMentionsInHome
        );

        GM_setValue(
            'showMediaButtons',
            userSettings.showMediaButtons
        );

        GM_setValue(
            'showLikesButton',
            userSettings.showLikesButton
        );

        GM_setValue(
            'buttonLanguage',
            userSettings.language
        );

        GM_setValue(
            'buttonColorTheme',
            userSettings.colorTheme
        );

        GM_setValue(
            'showRepostTimestamp',
            userSettings.showRepostTimestamp
        );

        GM_setValue(
            'revertMediaCarousel',
            userSettings.revertMediaCarousel
        );
    }

    let History_push = null;
    let History_replace = null;
    let shortcutUsername = null;
    let lastLightTheme = null;
    let featureSwitchWrapperInstalled =
        false;

    let featureSwitchRefreshScheduled =
        false;

    // ============================================================
    // Find top-level X React props
    // ============================================================

    function getTopLevelProps() {
        const root =
            document.querySelector('#react-root');

        if (!root || !root.firstElementChild) {
            return null;
        }

        const element =
            root.firstElementChild;

        let reactPropsKey = null;

        for (const key of Object.keys(element)) {
            if (key.indexOf('__reactProps') === 0) {
                reactPropsKey = key;
                break;
            }
        }

        if (!reactPropsKey) {
            return null;
        }

        try {
            return (
                element[reactPropsKey]
                    .children
                    .props
                    .children
                    .props
            ) || null;

        } catch (e) {
            return null;
        }
    }

    // ============================================================
    // history.push
    // ============================================================

    function tryFindHistory() {
        if (History_push) {
            return true;
        }

        const props = getTopLevelProps();

        if (
            !props ||
            !props.history ||
            typeof props.history.push !== 'function'
        ) {
            return false;
        }

        History_push = props.history.push;

        History_replace =
            typeof props.history.replace ===
                'function'
                ? props.history.replace
                : null;

        return true;
    }

    // ============================================================
    // SPA navigation
    // ============================================================

    function navigate(pathname, search = '') {
        let statePatch=null;if(isNewXUi()){const plan=planUnifiedMediaNavigation(pathname,search);search=plan.search;statePatch=plan.state;}
        if (isNewXUi()) {if (/^\/[^/]+\/media\/?$/.test(pathname)) beginUnifiedMediaOpening(pathname,search);else endUnifiedMediaOpening();}
        if (isNewXUi() && modernXRouterNavigate(pathname,search,statePatch)) return;
        if (History_push) {
            const query = {};

            if (search) {
                const params =
                    new URLSearchParams(
                        search.replace(/^\?/, '')
                    );

                for (const [key, value] of params) {
                    query[key] = value;
                }
            }

            try {
                History_push({
                    pathname,
                    hash: '',
                    query,
                    search
                });

                return;

            } catch (e) {
                // Fall back to location.href on failure
            }
        }

        location.href = pathname + search;
    }

    function refreshCurrentRoute() {
        tryPatchFeatureSwitch();

        const mediaItems =
            document.querySelectorAll(
                'main [data-testid="tweetPhoto"]'
            );

        for (const mediaItem of mediaItems) {
            const rect =
                mediaItem.getBoundingClientRect();

            if (
                rect.bottom <= 0 ||
                rect.top >= window.innerHeight ||
                rect.right <= 0 ||
                rect.left >= window.innerWidth
            ) {
                continue;
            }

            focusMediaComponent(mediaItem);
        }

        pulseVisibleMediaArticles(
            mediaItems,
            isEnabled(
                userSettings.revertMediaCarousel
            )
        );

        return mediaItems.length > 0;
    }

    function pulseVisibleMediaArticles(
        mediaItems,
        switchingToGrid
    ) {
        const visibilityTargets =
            new Set();

        for (const mediaItem of mediaItems) {
            const article =
                mediaItem.closest('article');

            if (!article) {
                continue;
            }

            const isCarousel =
                Boolean(
                    mediaItem.closest(
                        '[data-testid="ScrollSnap-SwipeableList"], [data-testid="ScrollSnap-List"]'
                    )
                );

            const isMultiImageGrid =
                !isCarousel &&
                article.querySelectorAll(
                    '[data-testid="tweetPhoto"]'
                ).length > 1;

            if (
                switchingToGrid
                    ? !isCarousel
                    : !isMultiImageGrid
            ) {
                continue;
            }

            const rect =
                mediaItem.getBoundingClientRect();

            if (
                rect.bottom <= 0 ||
                rect.top >= window.innerHeight ||
                rect.right <= 0 ||
                rect.left >= window.innerWidth
            ) {
                continue;
            }

            const visibilityTarget =
                article.closest(
                    '[data-testid="cellInnerDiv"]'
                ) || article;

            visibilityTargets.add(
                visibilityTarget
            );
        }

        for (
            const visibilityTarget of
            visibilityTargets
        ) {
            const previous = {
                transform:
                    visibilityTarget
                        .style.transform,
                visibility:
                    visibilityTarget
                        .style.visibility,
                pointerEvents:
                    visibilityTarget
                        .style.pointerEvents,
                transition:
                    visibilityTarget
                        .style.transition
            };

            visibilityTarget.style.transition =
                'none';

            visibilityTarget.style.pointerEvents =
                'none';

            visibilityTarget.style.visibility =
                'hidden';

            visibilityTarget.style.transform =
                'translate3d(0, calc(100vh + 2000px), 0)';

            visibilityTarget
                .getBoundingClientRect();

            function restoreArticle() {
                if (restored) {
                    return;
                }

                restored = true;

                clearTimeout(safetyTimer);

                tryPatchFeatureSwitch();

                visibilityTarget.style.transform =
                    previous.transform;

                visibilityTarget.style.visibility =
                    previous.visibility;

                visibilityTarget.style.pointerEvents =
                    previous.pointerEvents;

                visibilityTarget.style.transition =
                    previous.transition;
            }

            let restored = false;

            let safetyTimer = null;

            safetyTimer = setTimeout(
                restoreArticle,
                40
            );

            requestAnimationFrame(
                function () {
                    requestAnimationFrame(
                        restoreArticle
                    );
                }
            );
        }
    }

    function focusMediaComponent(mediaItem) {
        if (!mediaItem) {
            return;
        }

        const mediaLink =
            mediaItem.closest('a[href]');

        if (!mediaLink) {
            return;
        }

        try {
            mediaLink.focus({
                preventScroll: true
            });
        } catch (e) {
            mediaLink.focus();
        }
    }

    document.addEventListener(
        'pointerover',
        function (event) {
            if (
                !isEnabled(
                    userSettings.revertMediaCarousel
                )
            ) {
                return;
            }

            const mediaItem =
                event.target.closest &&
                event.target.closest(
                    '[data-testid="tweetPhoto"]'
                );

            if (
                !mediaItem ||
                !mediaItem.closest(
                    '[data-testid="ScrollSnap-SwipeableList"], [data-testid="ScrollSnap-List"]'
                )
            ) {
                return;
            }

            focusMediaComponent(mediaItem);
        },
        true
    );

    // ============================================================
    // Detect profile pages
    // ============================================================

    function getProfileUsername() {
        const parts =
            location.pathname
                .split('/')
                .filter(Boolean);

        if (parts.length === 0) {
            return null;
        }

        const username = parts[0];

        if (!isProfileUsername(username)) {
            return null;
        }

        if (parts.length === 1) {
            return username;
        }

        const profileTabs = new Set([
            'all',
            'reposts',
            'media',
            'with_replies',
            'highlights',
            'likes'
        ]);

        if (
            profileTabs.has(
                parts[1].toLowerCase()
            )
        ) {
            return username;
        }

        return null;
    }

    function getUsernameFromUserCell(userCell) {
        const avatar =
            userCell.querySelector(
                '[data-testid^="UserAvatar-Container-"]'
            );

        if (avatar) {
            const testId =
                avatar.getAttribute('data-testid') || '';

            const username =
                testId.replace(
                    'UserAvatar-Container-',
                    ''
                );

            if (/^[A-Za-z0-9_]{1,15}$/.test(username)) {
                return username;
            }
        }

        for (
            const element of
            userCell.querySelectorAll('span')
        ) {
            const text =
                element.textContent.trim();

            const match =
                text.match(
                    /^@([A-Za-z0-9_]{1,15})$/
                );

            if (match) {
                return match[1];
            }
        }

        return null;
    }

    // ============================================================
    // Detect plain /media pages
    // ============================================================

    function isPlainMediaPage() {
        if (
            !/^\/[^/]+\/media\/?$/.test(
                location.pathname
            )
        ) {
            return false;
        }

        const params =
            new URLSearchParams(
                location.search
            );

        return !params.has('filter');
    }

    // ============================================================
    // Legacy Media feature flag
    // ============================================================

    function tryPatchFeatureSwitch() {
        const props = getTopLevelProps();

        if (
            !props ||
            !props.contextProviderProps ||
            !props.contextProviderProps.featureSwitches
        ) {
            return false;
        }

        const featureSwitches =
            props.contextProviderProps.featureSwitches;

        const currentIsTrue =
            featureSwitches.isTrue;

        if (
            typeof currentIsTrue !== 'function'
        ) {
            return false;
        }

        if (
            currentIsTrue
                .__xProfileMediaControlWrapper ===
                    true
        ) {
            featureSwitchWrapperInstalled =
                true;

            return true;
        }

        const wrapperWasReplaced =
            featureSwitchWrapperInstalled;

        const wrappedIsTrue =
            function (flag) {
                if (
                    isEnabled(
                        userSettings
                            .revertMediaCarousel
                    ) &&
                    flag ===
                        'rweb_media_carousel_enabled'
                ) {
                    return false;
                }

                if (
                    flag ===
                        'responsive_web_profile_redesign_enabled' &&
                    isPlainMediaPage()
                ) {
                    return false;
                }

                return currentIsTrue.call(
                    this,
                    flag
                );
            };

        Object.defineProperty(
            wrappedIsTrue,
            '__xProfileMediaControlWrapper',
            {
                value: true
            }
        );

        featureSwitches.isTrue =
            wrappedIsTrue;

        featureSwitchWrapperInstalled =
            true;

        if (
            wrapperWasReplaced &&
            !featureSwitchRefreshScheduled
        ) {
            featureSwitchRefreshScheduled =
                true;

            setTimeout(
                function () {
                    featureSwitchRefreshScheduled =
                        false;

                    tryPatchFeatureSwitch();
                    refreshCurrentRoute();
                },
                0
            );
        }

        return (
            featureSwitches.isTrue ===
                wrappedIsTrue
        );
    }

    const initTimer =
        setInterval(
            function () {
                if (isNewXUi()) { clearInterval(initTimer); return; }
                tryPatchFeatureSwitch();

                const historyReady =
                    tryFindHistory();

                if (historyReady) {
                    clearInterval(initTimer);
                }
            },
            200
        );

    // ============================================================
    // Media tab
    // ============================================================

    function findMediaTab() {
        const links =
            document.querySelectorAll(
                'a[href]'
            );

        for (const link of links) {
            const href =
                link.getAttribute('href');

            if (!href) {
                continue;
            }

            let url;

            try {
                url =
                    new URL(
                        href,
                        location.origin
                    );

            } catch (e) {
                continue;
            }

            if (
                !/^\/[^/]+\/media\/?$/.test(
                    url.pathname
                )
            ) {
                continue;
            }

            const rect =
                link.getBoundingClientRect();

            if (
                rect.width > 40 &&
                rect.height > 20
            ) {
                return link;
            }
        }

        return null;
    }

    // ============================================================
    // Profile UI reference
    // ============================================================

    function getProfileUiContext() {
        const modernHeader = modernXProfileHeader();
        if (modernHeader) {
            const tabList = document.querySelector('main [role="tablist"]');
            const mediaTab = tabList && [...tabList.querySelectorAll('[role="tab"]')].at(-1);
            if (tabList && mediaTab) return {mediaTab, tabList, host: modernHeader};
        }
        const mediaTab =
            findMediaTab();

        if (!mediaTab) {
            return null;
        }

        const tabList =
            mediaTab.closest(
                '[role="tablist"]'
            );

        if (
            !tabList ||
            !tabList.parentElement
        ) {
            return null;
        }

        let host =
            tabList.parentElement;

        let candidate = host;

        for (
            let i = 0;
            i < 4 &&
            candidate &&
            candidate !== document.body;
            i++
        ) {
            const rect =
                candidate.getBoundingClientRect();

            if (
                rect.width > 500 &&
                rect.height > 80
            ) {
                host = candidate;
            }

            candidate =
                candidate.parentElement;
        }

        return {
            mediaTab,
            tabList,
            host
        };
    }

    // ============================================================
    // Light / Dark theme
    // ============================================================

    function isLightTheme() {
        const color =
            getComputedStyle(
                document.body
            ).backgroundColor;

        const match =
            color.match(
                /rgba?\((\d+),\s*(\d+),\s*(\d+)/
            );

        if (!match) {
            return false;
        }

        const r = Number(match[1]);
        const g = Number(match[2]);
        const b = Number(match[3]);

        const brightness =
            (
                r * 299 +
                g * 587 +
                b * 114
            ) / 1000;

        return brightness > 160;
    }

    function getBaseThemeColors() {
        const light = isLightTheme();

        return {
            background: light
                ? '#ffffff'
                : '#0e1217',

            border: light
                ? '#dde5e9'
                : '#3f474e',

            text: light
                ? '#0f1419'
                : '#e7e9ea'
        };
    }

    function getAccentTextColor() {
        return isLightTheme()
            ? '#0f1419'
            : '#e7e9ea';
    }

    // ============================================================
    // Button styles
    // ============================================================

    function refreshButtonStyle(button) {
        const base =
            getBaseThemeColors();

        const hovered =
            button.dataset.hovered === 'true';

        const pressed =
            button.dataset.pressed === 'true';

        if (hovered || pressed) {
            button.style.background =
                getAccentColor();

            button.style.borderColor =
                getAccentColor();

            button.style.color =
                getAccentTextColor();

        } else {
            button.style.background =
                base.background;

            button.style.borderColor =
                base.border;

            button.style.color =
                base.text;
        }

        button.style.filter =
            pressed
                ? `brightness(${getPressedBrightness()})`
                : 'none';
    }

    function addButtonEffects(button) {
        button.dataset.hovered = 'false';
        button.dataset.pressed = 'false';

        button.addEventListener(
            'mouseenter',
            function () {
                button.dataset.hovered = 'true';
                refreshButtonStyle(button);
            }
        );

        button.addEventListener(
            'mouseleave',
            function () {
                button.dataset.hovered = 'false';
                button.dataset.pressed = 'false';

                refreshButtonStyle(button);
            }
        );

        button.addEventListener(
            'mousedown',
            function () {
                button.dataset.pressed = 'true';
                refreshButtonStyle(button);
            }
        );

        button.addEventListener(
            'mouseup',
            function () {
                button.dataset.pressed = 'false';
                refreshButtonStyle(button);
            }
        );

        refreshButtonStyle(button);
    }

    function refreshAllShortcutButtons() {
        const wrapper =
            document.querySelector(
                '.x-profile-shortcut-wrapper'
            );

        if (!wrapper) {
            return;
        }

        for (
            const button of
            wrapper.querySelectorAll('button')
        ) {
            refreshButtonStyle(button);
        }
    }

    // ============================================================
    // Shortcut buttons
    // ============================================================

    function createShortcutButton(
        text,
        width,
        onClick
    ) {
        const button =
            document.createElement('button');

        button.textContent = text;

        button.style.cssText = `
            width: ${width}px;
            height: 22px;

            padding: 0 8px;

            border-style: solid;
            border-width: 1px;
            border-radius: 5px;

            font-size: 11px;
            font-weight: 600;
            line-height: 20px;
            text-align: center;
            white-space: nowrap;

            cursor: pointer;
            box-sizing: border-box;

            transition:
                background-color 0.10s ease,
                border-color 0.10s ease,
                color 0.10s ease,
                filter 0.06s ease;
        `;

        addButtonEffects(button);

        button.addEventListener(
            'click',
            function (event) {
                event.preventDefault();
                event.stopPropagation();

                onClick();
            }
        );

        return button;
    }

    function rebuildShortcutButtons() {
        const old =
            document.querySelector(
                '.x-profile-shortcut-wrapper'
            );

        if (old) {
            old.remove();
        }

        shortcutUsername = null;

        ensureShortcutButtons();
    }

    function ensureShortcutButtons() {
        const old =
            document.querySelector(
                '.x-profile-shortcut-wrapper'
            );

        const currentUsername =
            getProfileUsername();

        if (
            (
                !isEnabled(
                    userSettings.showMediaButtons
                ) &&
                !isEnabled(
                    userSettings.showLikesButton
                )
            ) ||
            !currentUsername
        ) {
            if (old) {
                old.remove();
            }

            shortcutUsername = null;

            return;
        }

        if (
            old &&
            shortcutUsername !== currentUsername
        ) {
            old.remove();
            shortcutUsername = null;
        }

        const existing =
            document.querySelector(
                '.x-profile-shortcut-wrapper'
            );

        if (existing) {
            refreshAllShortcutButtons();
            return;
        }

        const context =
            getProfileUiContext();

        if (!context) {
            return;
        }

        const { host } = context;

        const hostStyle =
            getComputedStyle(host);

        if (
            hostStyle.position === 'static'
        ) {
            host.style.position = 'relative';
        }

        if (
            hostStyle.overflow === 'hidden'
        ) {
            host.style.overflow = 'visible';
        }

        const wrapper =
            document.createElement('div');

        wrapper.className =
            'x-profile-shortcut-wrapper';

        wrapper.style.cssText = `
            position: absolute;

            right: 8px;
            bottom: 55px;

            z-index: 20;

            height: 22px;

            display: flex;
            justify-content: flex-end;
            align-items: center;

            gap: 4px;

            pointer-events: auto;
            box-sizing: border-box;
        `;

        // --------------------------------------------------------
        // Likes
        // --------------------------------------------------------

        if (
            isEnabled(
                userSettings.showLikesButton
            )
        ) {
            const likesButton =
                createShortcutButton(
                    '',
                    34,
                    function () {
                        navigate(
                            '/i/history/likes'
                        );
                    }
                );

            likesButton.setAttribute(
                'aria-label',
                userSettings.language === 'J'
                    ? 'いいね'
                    : 'Likes'
            );

            likesButton.innerHTML =
                '<svg viewBox="0 -960 960 960" aria-hidden="true" ' +
                'style="width:14px;height:14px;display:block;fill:currentColor;pointer-events:none">' +
                '<path d="m480-120-58-52q-101-91-167-157T150-447.5Q111-500 95.5-544T80-634q0-94 63-157t157-63q52 0 99 22t81 62q34-40 81-62t99-22q94 0 157 63t63 157q0 46-15.5 90T810-447.5Q771-395 705-329T538-172l-58 52Zm0-108q96-86 158-147.5t98-107q36-45.5 50-81t14-70.5q0-60-40-100t-100-40q-47 0-87 26.5T518-680h-76q-15-41-55-67.5T300-774q-60 0-100 40t-40 100q0 35 14 70.5t50 81q36 45.5 98 107T480-228Zm0-273Z"/>' +
                '</svg>';

            likesButton.style.display =
                'inline-flex';

            likesButton.style.alignItems =
                'center';

            likesButton.style.justifyContent =
                'center';

            likesButton.title =
                userSettings.language === 'J'
                    ? 'いいね'
                    : 'Likes';

            likesButton.style.marginRight =
                '10px';

            wrapper.appendChild(
                likesButton
            );
        }

        // --------------------------------------------------------
        // Photos / Videos
        // --------------------------------------------------------

        if (
            isEnabled(
                userSettings.showMediaButtons
            )
        ) {
            const isJapanese =
                userSettings.language === 'J';

            const photoText =
                isJapanese
                    ? '画像'
                    : 'Photos';

            const videoText =
                isJapanese
                    ? '動画'
                    : 'Videos';

            const photoButton =
                createShortcutButton(
                    photoText,
                    64,
                    function () {
                        navigate(
                            '/' +
                            currentUsername +
                            '/media',
                            '?filter=photo'
                        );
                    }
                );

            const videoButton =
                createShortcutButton(
                    videoText,
                    64,
                    function () {
                        navigate(
                            '/' +
                            currentUsername +
                            '/media',
                            '?filter=video'
                        );
                    }
                );

            wrapper.appendChild(
                photoButton
            );

            wrapper.appendChild(
                videoButton
            );
        }

        host.appendChild(wrapper);

        shortcutUsername =
            currentUsername;

        refreshAllShortcutButtons();
    }

    // ============================================================
    // Find Edit Profile / Follow / Following button
    // ============================================================

    // ============================================================
    // Settings menu text
    // ============================================================

        function getSettingsText() {
        if (userSettings.language === 'J') {
            return {
                title: '✦ スクリプト設定',
                openProfileFromAll:
                    'プロフの基本タブを「すべて」に',
                openMediaFromPhoto:
                    'メディアの基本タブを「写真」に',
                hideOtherMentionsInAll:
                    '「すべて」で他者宛の返信を隠す',
                hideFollowedMentionsInAll:
                    '└ フォロー中の人宛の返信も隠す',
                showHiddenReplyMarker:
                    '└ 返信を隠したポストに目印',
                hideUnfollowedMentionsInHome:
                    'ホームで未フォロー宛の返信を隠す',
                openMediaFromPhotoNote:
                    ' オフ時は、デフォルト設定の\n' +
                    '【写真・動画の混合グリッド】で表示されます',
                media: '写真・動画の個別ボタンを表示',
                mediaNote:
                    '【Ctrl+Shift+メディア】でも切り替えられます',
                likes: 'いいね欄への移動ボタンを表示',
                language: '表示言語',
                color: 'カラー',
		revertMediaCarousel:
                    'ポスト内のメディアをグリッドに',
                repostTimestamp:
                    'リポスト(RT) 時刻表示',
                cancel: 'キャンセル',
                save: '保存',
                settings: '設定'
            };
        }

        if (userSettings.language === 'K') {
            return {
                title: '✦ 스크립트 설정',
                openProfileFromAll:
                    '프로필 화면을 "전체" 탭부터 표시',
                openMediaFromPhoto:
                    '미디어를 "사진" 탭부터 표시',
                hideOtherMentionsInAll:
                    '"전체"에서 타인에게 보낸 답글 숨기기',
                hideFollowedMentionsInAll:
                    '└ 팔로우한 사람에게 보낸 답글도 숨김',
                showHiddenReplyMarker:
                    '└ 답글이 숨겨진 글에 표식 남기기',
                hideUnfollowedMentionsInHome:
                    '홈에서 미팔로우 대상 답글 숨기기',
                openMediaFromPhotoNote:
                    ' OFF 상태일 때는, 기본 설정인\n' +
                    '【사진・동영상 혼합 그리드】로 표시됩니다',
                media: '사진・동영상 개별 버튼을 표시',
                mediaNote:
                    '【Ctrl+Shift+미디어 클릭】으로도 전환할 수 있습니다',
                likes: '좋아요 목록 이동 버튼을 표시',
                language: '표시 언어',
                color: '컬러',
                revertMediaCarousel:
                    '글에 첨부된 미디어를 그리드로 표시',
                repostTimestamp:
                    '리포스트(RT) 시간 표시',
                cancel: '취소',
                save: '저장',
                settings: '설정'
            };
        }

        if (userSettings.language === 'SC') {
            return {
                title: '✦ 脚本设置',
                openProfileFromAll:
                    '个人资料从“全部”标签页开始显示',
                openMediaFromPhoto:
                    '媒体标签页从“照片”开始显示',
                hideOtherMentionsInAll:
                    '在“全部”中隐藏对他人的回复',
                hideFollowedMentionsInAll:
                    '└ 同时隐藏对已关注用户的回复',
                showHiddenReplyMarker:
                    '└ 为隐藏回复的帖子添加标记',
                hideUnfollowedMentionsInHome:
                    '在主页隐藏对未关注用户的回复',
                openMediaFromPhotoNote:
                    ' 关闭时，将恢复为默认的\n' +
                    '【照片・视频混合网格】显示模式',
                media: '显示照片・视频按钮',
                mediaNote:
                    '也可通过【Ctrl+Shift+点击媒体】切换',
                likes: '显示点赞列表跳转按钮',
                language: '显示语言',
                color: '颜色',
                revertMediaCarousel:
                    '将帖子内媒体显示为网格',
                repostTimestamp:
                    '转发(RT)时间显示',
                cancel: '取消',
                save: '保存',
                settings: '设置'
            };
        }

        if (userSettings.language === 'TC') {
            return {
                title: '✦ 指令碼設定',
                openProfileFromAll:
                    '個人資料從「全部」標籤頁開始顯示',
                openMediaFromPhoto:
                    '媒體標籤頁從「照片」開始顯示',
                hideOtherMentionsInAll:
                    '在「全部」中隱藏對他人的回覆',
                hideFollowedMentionsInAll:
                    '└ 同時隱藏對已關注用戶的回覆',
                showHiddenReplyMarker:
                    '└ 為已隱藏回覆的貼文添加標記',
                hideUnfollowedMentionsInHome:
                    '在首頁隱藏對未關注用戶的回覆',
                openMediaFromPhotoNote:
                    ' 關閉時，將恢復為預設的\n' +
                    '【照片・影片混合網格】顯示模式',
                media: '顯示照片・影片按鈕',
                mediaNote:
                    '也可透過【Ctrl+Shift+點擊媒體】切換',
                likes: '顯示按讚列表跳轉按鈕',
                language: '顯示語言',
                color: '顏色',
                revertMediaCarousel:
                    '將貼文內媒體顯示為網格',
                repostTimestamp:
                    '轉發(RT)時間顯示',
                cancel: '取消',
                save: '儲存',
                settings: '設定'
            };
        }

        return {
            title: '✦ Script Settings',
            openProfileFromAll:
                'Set default profile tab to “All”',
            openMediaFromPhoto:
                'Set default media tab to “Photos”',
            hideOtherMentionsInAll:
                'Hide replies to others in “All”',
            hideFollowedMentionsInAll:
                '└ Hide replies to followed users',
            showHiddenReplyMarker:
                '└ Mark posts with hidden replies',
            hideUnfollowedMentionsInHome:
                'Hide replies to non-follows in Home',
            openMediaFromPhotoNote:
                ' When OFF, the default\n' +
                '【Mixed Photos・Videos Grid】 is shown',
            media: 'Show Photos・Videos buttons',
            mediaNote:
                'Can also switch with 【Ctrl+Shift+Media Click】',
            likes: 'Show Likes navigation button',
            language: 'Language',
            color: 'Color',
	  revertMediaCarousel:
                'Show post media in a grid',
            repostTimestamp:
                'Show repost (RT) Timestamp',
            cancel: 'Cancel',
            save: 'Save',
            settings: 'Settings'
        };
    }

    // ============================================================
    // Settings popup
    // ============================================================

    function closeSettingsPopup() {
        const popup =
            document.querySelector(
                '.x-default-settings-popup'
            );

        if (popup) {
            popup.remove();
        }
    }

    function getSettingsPopupAccentColor(popup) {
        const selected = popup.querySelector('input[name="x-settings-color"]:checked');
        return accentColors[Number(selected?.value)] || getAccentColor();
    }

    function applySettingsPopupTheme() {
        const popup =
            document.querySelector(
                '.x-default-settings-popup'
            );

        if (!popup) {
            return;
        }

        const base =
            getBaseThemeColors();

        popup.style.background =
            base.background;

        popup.style.color =
            base.text;

        popup.style.borderColor =
            base.border;

        for (
            const control of
            popup.querySelectorAll(
                'select, .x-settings-action'
            )
        ) {
            control.style.background =
                base.background;

            control.style.color =
                base.text;

            control.style.borderColor =
                control.classList.contains(
                    'x-settings-language-select'
                )
                    ? isLightTheme()
                        ? '#cfd9de'
                        : '#536471'
                    : base.border;
        }

        for (const checkbox of popup.querySelectorAll('input[type="checkbox"]')) {
            checkbox.style.accentColor = getSettingsPopupAccentColor(popup);
        }

        const save =
            popup.querySelector(
                '.x-settings-save'
            );

        if (save) {
            save.style.background =
                getSettingsPopupAccentColor(popup);

            save.style.borderColor =
                getSettingsPopupAccentColor(popup);

            save.style.color =
                getAccentTextColor();
        }

        for (
            const choice of
            popup.querySelectorAll(
                '.x-settings-color-choice'
            )
        ) {
            const checked =
                choice.querySelector(
                    'input'
                )?.checked;

            choice.style.outline =
                checked
                    ? `2px solid ${base.text}`
                    : 'none';

            choice.style.outlineOffset =
                checked
                    ? '2px'
                    : '0';
        }
    }

    function openSettingsPopup(
        settingsButton = null
    ) {
        const existing =
            document.querySelector(
                '.x-default-settings-popup'
            );

        if (existing) {
            closeSettingsPopup();
            return;
        }

        const text =
            getSettingsText();

        const base =
            getBaseThemeColors();

        const popup =
            document.createElement('div');

        popup.className =
            'x-default-settings-popup';

        if (!settingsButton) {
            popup.dataset.globalShortcut =
                'true';
        }

        popup.style.cssText = `
            position: fixed;

            z-index: 2147483646;

            width: 270px;

            padding: 14px;

            border: 1px solid ${base.border};
            border-radius: 12px;

            background: ${base.background};
            color: ${base.text};

            box-shadow:
                0 8px 28px rgba(0, 0, 0, 0.24);

            font-family:
                -apple-system,
                BlinkMacSystemFont,
                "Segoe UI",
                Roboto,
                Helvetica,
                Arial,
                sans-serif;

            font-size: 13px;

            box-sizing: border-box;
        `;

        const title =
            document.createElement('div');

        title.style.cssText = `
            margin-bottom: 10px;

            display: flex;
            align-items: baseline;
            gap: 6px;
        `;

        const titleLabel =
            document.createElement('span');

        titleLabel.textContent =
            text.title;

        titleLabel.style.cssText = `
            font-size: 15px;
            font-weight: 700;
            line-height: 20px;
        `;

        const shortcutNote =
            document.createElement('span');

        shortcutNote.textContent =
            '【Ctrl+Shift+Z】';

        shortcutNote.style.cssText = `
            font-size: 10px;
            line-height: 14px;

            color: #71767b;
        `;

        title.append(
            titleLabel,
            shortcutNote
        );

        popup.appendChild(title);

        function createRow(labelText) {
            const row =
                document.createElement('div');

            row.style.cssText = `
                min-height: 36px;

                display: flex;
                align-items: center;
                justify-content: space-between;

                gap: 10px;
            `;

            const label =
                document.createElement('span');

            label.textContent =
                labelText;

            label.style.cssText = `
                font-weight: 500;
                line-height: 18px;
            `;

            row.appendChild(label);

            return row;
        }

        // --------------------------------------------------------

        const openProfileFromAllRow =
            createRow(text.openProfileFromAll);

        openProfileFromAllRow.style.minHeight =
            '30px';

        const openProfileFromAllCheckbox =
            document.createElement('input');

        openProfileFromAllCheckbox.type =
            'checkbox';

        openProfileFromAllCheckbox.checked =
            isEnabled(
                userSettings.openProfileFromAll
            );

        openProfileFromAllCheckbox.style.cssText = `
            width: 16px;
            height: 16px;
            flex: 0 0 16px;

            margin: 0;

            accent-color:
                ${getAccentColor()};

            cursor: pointer;
        `;

        openProfileFromAllRow.appendChild(
            openProfileFromAllCheckbox
        );

        popup.appendChild(
            openProfileFromAllRow
        );

        const hideOtherMentionsRow =
            createRow(text.hideOtherMentionsInAll);

        hideOtherMentionsRow.style.minHeight =
            '30px';

        const hideOtherMentionsCheckbox =
            document.createElement('input');

        hideOtherMentionsCheckbox.type =
            'checkbox';

        hideOtherMentionsCheckbox.checked =
            isEnabled(
                userSettings.hideOtherMentionsInAll
            );

        hideOtherMentionsCheckbox.style.cssText = `
            width: 16px;
            height: 16px;
            flex: 0 0 16px;

            margin: 0;

            accent-color:
                ${getAccentColor()};

            cursor: pointer;
        `;

        hideOtherMentionsRow.appendChild(
            hideOtherMentionsCheckbox
        );

        popup.appendChild(
            hideOtherMentionsRow
        );

        const hideFollowedMentionsRow =
            createRow(text.hideFollowedMentionsInAll);

        hideFollowedMentionsRow.style.minHeight =
            '22px';

        hideFollowedMentionsRow.style.marginTop =
            '-4px';

        const hideFollowedMentionsCheckbox =
            document.createElement('input');

        hideFollowedMentionsCheckbox.type =
            'checkbox';

        hideFollowedMentionsCheckbox.checked =
            isEnabled(
                userSettings.hideFollowedMentionsInAll
            );

        hideFollowedMentionsCheckbox.disabled =
            !hideOtherMentionsCheckbox.checked;

        hideFollowedMentionsCheckbox.style.cssText = `
            width: 12px;
            height: 12px;

            margin: 0 2px 0 0;

            accent-color:
                ${getAccentColor()};

            cursor: pointer;
            flex: 0 0 12px;
            filter: brightness(0.67) saturate(0.80);
        `;

        hideFollowedMentionsRow.style.paddingLeft =
            '14px';

        hideFollowedMentionsRow.firstElementChild.style.fontSize =
            '12px';

        hideFollowedMentionsRow.firstElementChild.style.fontWeight =
            '400';

        hideFollowedMentionsRow.firstElementChild.style.lineHeight =
            '16px';

        hideOtherMentionsCheckbox.addEventListener(
            'change',
            function () {
                hideFollowedMentionsCheckbox.disabled =
                    !hideOtherMentionsCheckbox.checked;

                hideFollowedMentionsRow.style.opacity =
                    hideOtherMentionsCheckbox.checked
                        ? '1'
                        : '0.45';
            }
        );

        hideFollowedMentionsRow.style.opacity =
            hideOtherMentionsCheckbox.checked
                ? '1'
                : '0.45';

        hideFollowedMentionsRow.appendChild(
            hideFollowedMentionsCheckbox
        );

        popup.appendChild(
            hideFollowedMentionsRow
        );

        const showHiddenReplyMarkerRow =
            createRow(text.showHiddenReplyMarker);

        showHiddenReplyMarkerRow.style.minHeight =
            '22px';

        showHiddenReplyMarkerRow.style.marginTop =
            '-2px';

        showHiddenReplyMarkerRow.style.paddingLeft =
            '14px';

        showHiddenReplyMarkerRow.firstElementChild.style.fontSize =
            '12px';

        showHiddenReplyMarkerRow.firstElementChild.style.fontWeight =
            '400';

        showHiddenReplyMarkerRow.firstElementChild.style.lineHeight =
            '16px';

        const showHiddenReplyMarkerCheckbox =
            document.createElement('input');

        showHiddenReplyMarkerCheckbox.type =
            'checkbox';

        showHiddenReplyMarkerCheckbox.checked =
            isEnabled(
                userSettings.showHiddenReplyMarker
            );

        showHiddenReplyMarkerCheckbox.style.cssText = `
            width: 12px;
            height: 12px;

            margin: 0 2px 0 0;

            accent-color:
                ${getAccentColor()};

            cursor: pointer;
            flex: 0 0 12px;
            filter: brightness(0.67) saturate(0.80);
        `;

        function refreshHiddenReplyMarkerDependency() {
            showHiddenReplyMarkerCheckbox.disabled =
                !hideOtherMentionsCheckbox.checked;

            showHiddenReplyMarkerRow.style.opacity =
                hideOtherMentionsCheckbox.checked
                    ? '1'
                    : '0.45';
        }

        hideOtherMentionsCheckbox.addEventListener(
            'change',
            refreshHiddenReplyMarkerDependency
        );

        refreshHiddenReplyMarkerDependency();

        showHiddenReplyMarkerRow.appendChild(
            showHiddenReplyMarkerCheckbox
        );

        popup.appendChild(
            showHiddenReplyMarkerRow
        );

        const hideUnfollowedMentionsRow =
            createRow(text.hideUnfollowedMentionsInHome);

        hideUnfollowedMentionsRow.style.marginBottom =
            '-3px';

        const hideUnfollowedMentionsCheckbox =
            document.createElement('input');

        hideUnfollowedMentionsCheckbox.type =
            'checkbox';

        hideUnfollowedMentionsCheckbox.checked =
            isEnabled(
                userSettings.hideUnfollowedMentionsInHome
            );

        hideUnfollowedMentionsCheckbox.style.cssText = `
            width: 16px;
            height: 16px;
            flex: 0 0 16px;

            margin: 0;

            accent-color:
                ${getAccentColor()};

            cursor: pointer;
        `;

        hideUnfollowedMentionsRow.appendChild(
            hideUnfollowedMentionsCheckbox
        );

        popup.appendChild(
            hideUnfollowedMentionsRow
        );

        // --------------------------------------------------------
        // Open Media from Photos ON/OFF
        // --------------------------------------------------------

        const openMediaFromPhotoRow =
            createRow(text.openMediaFromPhoto);

        const openMediaFromPhotoCheckbox =
            document.createElement('input');

        openMediaFromPhotoCheckbox.type =
            'checkbox';

        openMediaFromPhotoCheckbox.checked =
            isEnabled(
                userSettings.openMediaFromPhoto
            );

        openMediaFromPhotoCheckbox.style.cssText = `
            width: 16px;
            height: 16px;
            flex: 0 0 16px;

            margin: 0;

            accent-color:
                ${getAccentColor()};

            cursor: pointer;
        `;

        openMediaFromPhotoRow.appendChild(
            openMediaFromPhotoCheckbox
        );

        popup.appendChild(
            openMediaFromPhotoRow
        );

        const photoTimelineRow=createRow(({J:'画像タブをタイムラインで表示',K:'이미지 탭을 타임라인으로 표시',E:'Show Photos as a timeline',SC:'以时间线显示图片',TC:'以時間軸顯示圖片'})[userSettings.language]||'Show Photos as a timeline');
        const photoTabTimelineCheckbox=document.createElement('input');photoTabTimelineCheckbox.type='checkbox';photoTabTimelineCheckbox.checked=isEnabled(userSettings.photoTabTimeline);
        const videoGridRow=createRow(({J:'動画タブをグリッドで表示',K:'동영상 탭을 그리드로 표시',E:'Show Videos as a grid',SC:'以网格显示视频',TC:'以網格顯示影片'})[userSettings.language]||'Show Videos as a grid');
        const videoTabGridCheckbox=document.createElement('input');videoTabGridCheckbox.type='checkbox';videoTabGridCheckbox.checked=isEnabled(userSettings.videoTabGrid);
        const liveHiddenRow=createRow(({J:'ライブ配信タブを非表示',K:'라이브 스트림 탭 숨기기',E:'Hide Live tab',SC:'隐藏直播标签页',TC:'隱藏直播分頁'})[userSettings.language]||'Hide live streams');
        const hideLiveStreamsCheckbox=document.createElement('input');hideLiveStreamsCheckbox.type='checkbox';hideLiveStreamsCheckbox.checked=isEnabled(userSettings.hideLiveStreams);
        for(const [row,input]of [[photoTimelineRow,photoTabTimelineCheckbox],[videoGridRow,videoTabGridCheckbox],[liveHiddenRow,hideLiveStreamsCheckbox]]) {
            input.style.cssText='width:16px;height:16px;flex:0 0 16px;margin:0;accent-color:'+getAccentColor()+';cursor:pointer';row.appendChild(input);
        }

        const openMediaFromPhotoNote =
            document.createElement('div');

        openMediaFromPhotoNote.textContent =
            text.openMediaFromPhotoNote;

        openMediaFromPhotoNote.style.cssText = `
            margin-top: -7px;
            margin-bottom: 0px;
            padding-right: 4px;

            font-size: 10px;
            line-height: 1.45;
            white-space: pre-wrap;

            color: #71767b;
        `;

        popup.appendChild(
            openMediaFromPhotoNote
        );

        // --------------------------------------------------------
        // Media buttons ON/OFF
        // --------------------------------------------------------

        const mediaRow =
            createRow(text.media);

        const mediaCheckbox =
            document.createElement('input');

        mediaCheckbox.type =
            'checkbox';

        mediaCheckbox.checked =
            isEnabled(
                userSettings.showMediaButtons
            );

        mediaCheckbox.style.cssText = `
            width: 16px;
            height: 16px;
            flex: 0 0 16px;

            margin: 0;

            accent-color:
                ${getAccentColor()};

            cursor: pointer;
        `;

                mediaRow.appendChild(
            mediaCheckbox
        );

        popup.appendChild(mediaRow);

        const mediaNote =
            document.createElement(
                'div'
            );

        mediaNote.textContent =
            text.mediaNote;

        mediaNote.style.cssText = `
            margin-top: -7px;
            margin-bottom: 0px;
            padding-right: 4px;

            font-size: 10px;
            line-height: 1.45;
            white-space: pre-wrap;

            color: #71767b;
        `;

        popup.appendChild(
            mediaNote
        );

        // --------------------------------------------------------
        // Likes ON/OFF
        // --------------------------------------------------------

        const likesRow =
            createRow(text.likes);

        likesRow.style.marginBottom =
            '-3px';

        const likesCheckbox =
            document.createElement('input');

        likesCheckbox.type =
            'checkbox';

        likesCheckbox.checked =
            isEnabled(
                userSettings.showLikesButton
            );

        likesCheckbox.style.cssText = `
            width: 16px;
            height: 16px;
            flex: 0 0 16px;

            margin: 0;

            accent-color:
                ${getAccentColor()};

            cursor: pointer;
        `;

        likesRow.appendChild(
            likesCheckbox
        );

        popup.appendChild(likesRow);

        // --------------------------------------------------------
        // Language
        // --------------------------------------------------------

        const languageRow =
            createRow(text.language);

        const languageSelect =
            document.createElement('select');

        languageSelect.className =
            'x-settings-language-select';

        languageSelect.style.cssText = `
            width: 112px;
            height: 29px;

            padding: 0 7px;

            border: 1px solid ${
                isLightTheme()
                    ? '#cfd9de'
                    : '#536471'
            };
            border-radius: 6px;

            background: ${base.background};
            color: ${base.text};

            cursor: pointer;
        `;

        for (const [value, label] of [
            ['J', '日本語'],
            ['E', 'English'],
            ['K', '한국어'],
            ['SC', '简体中文'],
            ['TC', '繁體中文']
        ]) {
            const option =
                document.createElement('option');

            option.value = value;
            option.textContent = label;
            languageSelect.appendChild(option);
        }

        languageSelect.value =
            userSettings.language;

        languageRow.appendChild(
            languageSelect
        );

        popup.appendChild(
            languageRow
        );

        // --------------------------------------------------------
        // Color
        // --------------------------------------------------------

        const colorRow =
            createRow(text.color);
            colorRow.style.marginTop = '-3px';

        const colorGroup =
            document.createElement('div');

        colorGroup.style.cssText = `
            display: flex;
            align-items: center;

            gap: 8px;
        `;

        for (
            let number = 1;
            number <= 6;
            number++
        ) {
            const choice =
                document.createElement('label');

            choice.className =
                'x-settings-color-choice';

            choice.title =
                String(number);

            choice.style.cssText = `
                position: relative;

                width: 17px;
                height: 17px;

                display: inline-flex;
                align-items: center;
                justify-content: center;

                border-radius: 50%;

                background:
                    ${accentColors[number]};

                cursor: pointer;

                box-sizing: border-box;
            `;

            const radio =
                document.createElement('input');

            radio.type = 'radio';
            radio.name =
                'x-settings-color';

            radio.value =
                String(number);

            radio.checked =
                number ===
                userSettings.colorTheme;

            radio.style.cssText = `
                position: absolute;
                opacity: 0;
                pointer-events: none;
            `;

            radio.addEventListener(
                'change',
                applySettingsPopupTheme
            );

            choice.appendChild(radio);
            colorGroup.appendChild(choice);
        }

        colorRow.appendChild(
            colorGroup
        );

        popup.appendChild(colorRow);

        // --------------------------------------------------------
        // Repost (Retweet) Timestamp
        // --------------------------------------------------------

        const repostTimestampRow =
            createRow(
                text.repostTimestamp
            );

        const repostTimestampCheckbox =
            document.createElement(
                'input'
            );

        repostTimestampCheckbox.type =
            'checkbox';

        repostTimestampCheckbox.checked =
            isEnabled(
                userSettings.showRepostTimestamp
            );

        repostTimestampCheckbox.style.cssText = `
            width: 16px;
            height: 16px;
            flex: 0 0 16px;

            margin: 0;

            accent-color:
                ${getAccentColor()};

            cursor: pointer;
        `;

        repostTimestampRow.appendChild(
            repostTimestampCheckbox
        );

        // --------------------------------------------------------
        // Revert Media Carousel
        // --------------------------------------------------------

        const actionMoveRow=createRow(({J:'DM・フォローボタンの位置を変更',K:'DM・팔로우 버튼의 위치 변경',E:'Reposition DM & Follow buttons',SC:'调整私信和关注按钮的位置',TC:'調整私訊和跟隨按鈕的位置'})[userSettings.language] || 'Reposition DM & Follow buttons');
        const actionMoveCheckbox=document.createElement('input');actionMoveCheckbox.type='checkbox';actionMoveCheckbox.checked=isEnabled(userSettings.moveProfileActions);actionMoveCheckbox.style.cssText='width:16px;height:16px;flex:0 0 16px;margin:0;accent-color:'+getAccentColor()+';cursor:pointer';actionMoveRow.appendChild(actionMoveCheckbox);
        const revertMediaCarouselRow =
            createRow(
                text.revertMediaCarousel
            );

        revertMediaCarouselRow.style.marginBottom =
            '-3px';

        const revertMediaCarouselCheckbox =
            document.createElement(
                'input'
            );

        revertMediaCarouselCheckbox.type =
            'checkbox';

        revertMediaCarouselCheckbox.checked =
            isEnabled(
                userSettings.revertMediaCarousel
            );

        revertMediaCarouselCheckbox.style.cssText = `
            width: 16px;
            height: 16px;
            flex: 0 0 16px;

            margin: 0;

            accent-color:
                ${getAccentColor()};

            cursor: pointer;
        `;

        revertMediaCarouselRow.appendChild(
            revertMediaCarouselCheckbox
        );

        const firstSettingsSeparator =
            document.createElement('div');

        firstSettingsSeparator.style.cssText =
            `height:0;margin:5px 0;` +
            `border-top:1px solid ${base.border};` +
            `box-sizing:border-box;opacity:.85;`;

        const secondSettingsSeparator =
            document.createElement('div');

        secondSettingsSeparator.style.cssText =
            `height:0;margin:5px 0 2px;` +
            `border-top:1px solid ${base.border};` +
            `box-sizing:border-box;opacity:.85;`;

        popup.append(
            openMediaFromPhotoRow,
            openMediaFromPhotoNote,
            photoTimelineRow,
            videoGridRow,
            liveHiddenRow,
            mediaRow,
            mediaNote,
            likesRow,
            firstSettingsSeparator,
            hideOtherMentionsRow,
            hideFollowedMentionsRow,
            showHiddenReplyMarkerRow,
            hideUnfollowedMentionsRow,
            secondSettingsSeparator,
            actionMoveRow,
            revertMediaCarouselRow,
            repostTimestampRow,
            languageRow,
            colorRow
        );

        // --------------------------------------------------------
        // Footer
        // --------------------------------------------------------

        const footer =
            document.createElement('div');

        footer.style.cssText = `
            margin-top: 12px;

            position: relative;
            height: 30px;
        `;

        function createActionButton(label) {

            const button =
                  document.createElement(
                      'button'
                  );

            button.className =
                'x-settings-action';

            button.textContent =
                label;

            button.style.cssText = `
                width: 80px;
                min-width: 80px;
                height: 30px;

                padding: 0 8px;
                flex: 0 0 80px;

                border: 1px solid ${base.border};
                border-radius: 7px;

                background: ${base.background};
                color: ${base.text};

                display: inline-flex;
                align-items: center;
                justify-content: center;

                font-size: 12px;
                font-weight: 600;
                line-height: 1;
                text-align: center;

                cursor: pointer;
                box-sizing: border-box;
                `;

            return button;
        }

        const cancelButton =
            createActionButton(
                text.cancel
            );

        cancelButton.textContent = '';

        cancelButton.setAttribute(
            'aria-label',
            text.cancel
        );

        cancelButton.title =
            text.cancel;

        cancelButton.style.width =
            '30px';

        cancelButton.style.minWidth =
            '30px';

        cancelButton.style.flex =
            '0 0 30px';

        cancelButton.style.padding =
            '0';

        cancelButton.style.position =
            'absolute';

        cancelButton.style.left =
            'calc(50% + 48px)';

        cancelButton.style.top =
            '0';

        cancelButton.innerHTML =
            '<svg viewBox="0 0 24 24" aria-hidden="true" ' +
            'style="width:14px;height:14px;display:block;fill:currentColor;pointer-events:none">' +
            '<path d="M18.3 5.71 12 12l6.3 6.29-1.41 1.42L10.59 13.41 4.29 19.71 2.88 18.3 9.17 12 2.88 5.7 4.29 4.29 10.59 10.59 16.89 4.29z"/>' +
            '</svg>';

        const saveButton =
            createActionButton(
                text.save
            );

        saveButton.classList.add(
            'x-settings-save'
        );

        saveButton.style.background =
            getAccentColor();

        saveButton.style.borderColor =
            getAccentColor();

        saveButton.style.color =
            getAccentTextColor();

        saveButton.style.position =
            'absolute';

        saveButton.style.left =
            '50%';

        saveButton.style.top =
            '0';

        saveButton.style.transform =
            'translateX(-50%)';

        saveButton.style.transition =
            'filter 0.12s ease';

        saveButton.addEventListener(
            'mouseenter',
            function () {
                saveButton.style.filter =
                    'brightness(1.12)';
            }
        );

        saveButton.addEventListener(
            'mouseleave',
            function () {
                saveButton.style.filter =
                    'none';
            }
        );

        saveButton.addEventListener(
            'mousedown',
            function () {
                saveButton.style.filter =
                    `brightness(${getPressedBrightness()})`;
            }
        );

        saveButton.addEventListener(
            'mouseup',
            function () {
                saveButton.style.filter =
                    'brightness(1.12)';
            }
        );

        cancelButton.addEventListener(
            'click',
            function (event) {
                event.preventDefault();
                event.stopPropagation();

                closeSettingsPopup();
            }
        );

        saveButton.addEventListener(
            'click',
            function (event) {
                event.preventDefault();

                const selectedColor =
                    popup.querySelector(
                        'input[name="x-settings-color"]:checked'
                    );

                const previousRevertMediaCarousel =
                    userSettings.revertMediaCarousel;

                const previousOpenMediaFromPhoto =
                    userSettings.openMediaFromPhoto;

                const previousOpenProfileFromAll =
                    userSettings.openProfileFromAll;

                saveUserSettings({
                    photoTabTimeline:photoTabTimelineCheckbox.checked?'O':'X',
                    videoTabGrid:videoTabGridCheckbox.checked?'O':'X',
                    hideLiveStreams:hideLiveStreamsCheckbox.checked?'O':'X',
                    moveProfileActions:actionMoveCheckbox.checked ? 'O' : 'X',
                    openProfileFromAll:
                        openProfileFromAllCheckbox.checked
                            ? 'O'
                            : 'X',

                    hideUnfollowedMentionsInHome:
                        hideUnfollowedMentionsCheckbox.checked
                            ? 'O'
                            : 'X',

                    hideOtherMentionsInAll:
                        hideOtherMentionsCheckbox.checked
                            ? 'O'
                            : 'X',

                    hideFollowedMentionsInAll:
                        hideFollowedMentionsCheckbox.checked
                            ? 'O'
                            : 'X',

                    showHiddenReplyMarker:
                        showHiddenReplyMarkerCheckbox.checked
                            ? 'O'
                            : 'X',

                    openMediaFromPhoto:
                        openMediaFromPhotoCheckbox.checked
                            ? 'O'
                            : 'X',

                    showMediaButtons:
                        mediaCheckbox.checked
                            ? 'O'
                            : 'X',

                    showLikesButton:
                        likesCheckbox.checked
                            ? 'O'
                            : 'X',

                    showRepostTimestamp:
                        repostTimestampCheckbox.checked
                            ? 'O'
                            : 'X',

                    revertMediaCarousel:
                        revertMediaCarouselCheckbox.checked
                            ? 'O'
                            : 'X',

                    language:
                        languageSelect.value,

                    colorTheme:
                        selectedColor
                            ? Number(
                                selectedColor.value
                            )
                            : userSettings.colorTheme
                });

                closeSettingsPopup();

                rebuildShortcutButtons();
                refreshSettingsButton();
                ensureSettingsButton();
                refreshRepostTimestamps();
                tryPatchFeatureSwitch();
                compactModernProfileActions();

                if (
                    previousOpenProfileFromAll !==
                        userSettings.openProfileFromAll
                ) {
                    const profileRouteMatch =
                        location.pathname.match(
                            /^\/([A-Za-z0-9_]{1,15})(\/all)?\/?$/
                        );

                    if (
                        profileRouteMatch &&
                        isProfileUsername(profileRouteMatch[1])
                    ) {
                        navigate(
                            '/' + profileRouteMatch[1] +
                            (
                                isEnabled(
                                    userSettings.openProfileFromAll
                                )
                                    ? '/all'
                                    : ''
                            )
                        );
                    }
                }

                if (
                    previousRevertMediaCarousel !==
                        userSettings.revertMediaCarousel
                ) {
                    refreshCurrentRoute();
                }

                if (
                    previousOpenMediaFromPhoto !==
                        userSettings.openMediaFromPhoto &&
                    /^\/[^/]+\/media\/?$/.test(
                        location.pathname
                    )
                ) {
                    navigate(
                        location.pathname,
                        isEnabled(
                            userSettings.openMediaFromPhoto
                        )
                            ? '?filter=photo'
                            : ''
                    );
                }
            }
        );

        footer.append(
            saveButton,
            cancelButton
        );

        popup.appendChild(footer);

        document.body.appendChild(popup);

        // --------------------------------------------------------
        // Display popup
        // --------------------------------------------------------

        const mobilePopupMode =
            /Android|Mobi|iPhone|iPad|iPod/i.test(
                navigator.userAgent
            ) || window.innerWidth <= 440;

        const buttonRect =
            settingsButton
                ? settingsButton
                    .getBoundingClientRect()
                : {
                    right:
                        window.innerWidth - 25,
                    top: 10
                };

        if (mobilePopupMode) {
            popup.style.maxWidth =
                'calc(100vw - 20px)';
        }

        const popupRect =
            popup.getBoundingClientRect();

        let left =
            buttonRect.right -
            popupRect.width;

        left =
            Math.max(
                10,
                Math.min(
                    left,
                    window.innerWidth -
                    popupRect.width -
                    10
                )
            );

        const preferredTop =
            settingsButton
                ? buttonRect.top
                : 10;

        const hasEnoughVerticalSpace =
            preferredTop +
            popupRect.height <=
            window.innerHeight - 10;

        const fixedTop =
            mobilePopupMode
                ? 28
                : 10;

        const top =
            hasEnoughVerticalSpace
                ? preferredTop
                : fixedTop;

        if (!hasEnoughVerticalSpace) {
            popup.style.maxHeight =
                `calc(100dvh - ${fixedTop + 10}px)`;

            popup.style.overflowY =
                'auto';

            popup.style.overscrollBehavior =
                'contain';

        }

        popup.style.left =
            `${Math.round(left)}px`;

        popup.style.top =
            `${Math.round(top)}px`;

        applySettingsPopupTheme();

        popup.addEventListener(
            'click',
            function (event) {
                event.stopPropagation();
            }
        );
    }

    // ============================================================
    // Settings button
    // ============================================================

    function refreshSettingsButton() {
        const button =
            document.querySelector(
                '.x-profile-settings-button'
            );

        if (!button) {
            return;
        }

        const text =
            getSettingsText();

        button.title =
            text.settings;

        button.setAttribute(
            'aria-label',
            text.settings
        );

        refreshButtonStyle(button);
    }

        function ensureSettingsButton() {
        const currentUsername =
            getProfileUsername();

        let existingWrapper =
            document.querySelector(
                '.x-profile-settings-wrapper'
            );

        if (!currentUsername) {
            if (existingWrapper) {
                existingWrapper.remove();
            }

            const popup =
                document.querySelector(
                    '.x-default-settings-popup'
                );

            if (
                !popup ||
                popup.dataset
                    .globalShortcut !== 'true'
            ) {
                closeSettingsPopup();
            }

            return;
        }

        // --------------------------------------------------------

        const userName =
            document.querySelector(
                '[data-testid="UserName"]'
            );

        if (!userName) {
            return;
        }

        const profileOuter =
            userName.parentElement;

        if (!profileOuter) {
            return;
        }

        // --------------------------------------------------------

        const outerStyle =
            getComputedStyle(
                profileOuter
            );

        if (
            outerStyle.position ===
            'static'
        ) {
            profileOuter.style.position =
                'relative';
        }

        if (
            outerStyle.overflow ===
            'hidden'
        ) {
            profileOuter.style.overflow =
                'visible';
        }

        let wrapper =
            existingWrapper;

        let button =
            wrapper?.querySelector(
                '.x-profile-settings-button'
            );

        // --------------------------------------------------------

        if (
            wrapper &&
            wrapper.dataset.username !==
                currentUsername
        ) {
            wrapper.remove();

            wrapper = null;
            button = null;
        }

        // --------------------------------------------------------
        // Recreate the button if X rebuilds the profile DOM
        // --------------------------------------------------------

        if (
            wrapper &&
            wrapper.parentElement !==
                profileOuter
        ) {
            wrapper.remove();

            wrapper = null;
            button = null;
        }

        // --------------------------------------------------------

        if (
            !wrapper ||
            !button
        ) {
            wrapper =
                document.createElement(
                    'div'
                );

            wrapper.className =
                'x-profile-settings-wrapper';

            wrapper.dataset.username =
                currentUsername;

            wrapper.style.cssText = `
                position: absolute;

                top: 51px;
                right: 9px;

                z-index: 21;

                width: 22px;
                height: 22px;

                display: flex;
                align-items: center;
                justify-content: center;

                pointer-events: auto;
            `;

            button =
                document.createElement(
                    'button'
                );

            button.className =
                'x-profile-settings-button';

            button.style.cssText = `
                position: relative;

                width: 22px;
                height: 22px;

                padding: 0;

                border-style: solid;
                border-width: 1px;
                border-radius: 50%;

                display: flex;
                align-items: center;
                justify-content: center;

                font-size: 12px;
                line-height: 1;
                text-align: center;

                cursor: pointer;
                box-sizing: border-box;

                transition:
                    background-color 0.10s ease,
                    border-color 0.10s ease,
                    color 0.10s ease,
                    filter 0.06s ease;
            `;

            const settingsIcon =
                  document.createElementNS(
                      'http://www.w3.org/2000/svg',
                      'svg'
                  );

            settingsIcon.setAttribute(
                'viewBox',
                '0 0 24 24'
            );

            settingsIcon.setAttribute(
                'aria-hidden',
                'true'
            );

            settingsIcon.style.cssText = `
                width: 14px;
                height: 14px;

                display: block;

                fill: currentColor;
                pointer-events: none;
            `;

            const settingsIconPath =
                  document.createElementNS(
                      'http://www.w3.org/2000/svg',
                      'path'
                  );

            settingsIconPath.setAttribute(
                'd',
                'M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.07-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.61-.22l-2.39.96a7.1 7.1 0 0 0-1.62-.94L14.38 2.8a.5.5 0 0 0-.49-.4h-3.84a.5.5 0 0 0-.49.4L9.2 5.32c-.58.24-1.12.56-1.62.94L5.19 5.3a.5.5 0 0 0-.61.22L2.66 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.05.31-.08.64-.08.96 0 .31.03.62.08.92L2.78 14.5a.5.5 0 0 0-.12.64l1.92 3.32a.5.5 0 0 0 .61.22l2.39-.96c.5.39 1.04.7 1.62.94l.36 2.54a.5.5 0 0 0 .49.4h3.84a.5.5 0 0 0 .49-.4l.36-2.54c.58-.24 1.12-.55 1.62-.94l2.39.96a.5.5 0 0 0 .61-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.02-1.56zM12 15.5A3.5 3.5 0 1 1 12 8a3.5 3.5 0 0 1 0 7.5z'
            );

            settingsIcon.appendChild(
                settingsIconPath
            );

            button.appendChild(
                settingsIcon
            );

            addButtonEffects(
                button
            );

            button.addEventListener(
                'click',
                function (event) {
                    event.preventDefault();
                    event.stopPropagation();

                    openSettingsPopup(
                        button
                    );
                }
            );

            wrapper.appendChild(
                button
            );

            profileOuter.appendChild(
                wrapper
            );
        }

        refreshSettingsButton();
    }

    // ============================================================
    // Close popup when clicking outside
    // ============================================================

    document.addEventListener(
        'click',
        function (event) {
            const popup =
                document.querySelector(
                    '.x-default-settings-popup'
                );

            if (!popup) {
                return;
            }

            if (
                event.target.closest(
                    '.x-profile-settings-button'
                )
            ) {
                return;
            }

            if (!popup.contains(event.target)) {
                closeSettingsPopup();
            }
        }
    );

    // ============================================================
    // Global settings shortcut (Ctrl+Shift+Z)
    // ============================================================

    function isTextEntryTarget(target) {
        if (
            !target ||
            typeof target.closest !== 'function'
        ) {
            return false;
        }

        if (
            target.closest(
                'textarea, select, [contenteditable="true"], [role="textbox"]'
            )
        ) {
            return true;
        }

        const input =
            target.closest('input');

        if (!input) {
            return false;
        }

        return [
            'text',
            'search',
            'email',
            'url',
            'tel',
            'password',
            'number'
        ].includes(
            (input.type || 'text')
                .toLowerCase()
        );
    }

    document.addEventListener(
        'keydown',
        function (event) {
            if (
                event.code !== 'KeyZ' ||
                !event.ctrlKey ||
                !event.shiftKey ||
                event.altKey ||
                event.metaKey ||
                event.repeat ||
                isTextEntryTarget(event.target)
            ) {
                return;
            }

            event.preventDefault();
            event.stopImmediatePropagation();

            openSettingsPopup();
        },
        true
    );

    // ============================================================
    // Repost (Retweet) Timestamp
    // ============================================================

    const pageWindow =
        unsafeWindow;

    const repostTimes =
        new Map();

    const replyTargets =
        new Map();

    const replyParentIds =
        new Map();

    const tweetAuthors =
        new Map();

    const usernamesById =
        new Map();

    const followingByUsername =
        new Map();

    const followingCacheKey =
        'x-home-mention-following-cache-v3';

    const followingCacheMaxAge =
        24 * 60 * 60 * 1000;

    let followingCacheViewer = '';

    const followingCachedUsernames =
        new Set();

    function loadFollowingCache(viewer) {
        if (!viewer || followingCacheViewer === viewer) {
            return;
        }

        if (followingCacheViewer) {
            followingByUsername.clear();
        }

        followingCacheViewer = viewer;

        followingCachedUsernames.clear();

        const cache = GM_getValue(
            followingCacheKey,
            {}
        );

        const entries =
            cache && typeof cache === 'object'
                ? cache[viewer]
                : null;

        if (!entries || typeof entries !== 'object') {
            return;
        }

        const now = Date.now();

        for (const [username, value] of
            Object.entries(entries)) {
            if (
                Array.isArray(value) &&
                typeof value[0] === 'boolean' &&
                Number.isFinite(value[1]) &&
                now - value[1] < followingCacheMaxAge
            ) {
                followingCachedUsernames.add(
                    username
                );

                followingByUsername.set(
                    username,
                    value[0]
                );
            }
        }
    }

    function saveFollowingCache(
        viewer,
        username,
        following
    ) {
        if (!viewer) {
            return;
        }

        const stored = GM_getValue(
            followingCacheKey,
            {}
        );

        const cache =
            stored && typeof stored === 'object'
                ? stored
                : {};

        const entries =
            cache[viewer] &&
            typeof cache[viewer] === 'object'
                ? cache[viewer]
                : {};

        entries[username] = [
            following,
            Date.now()
        ];

        cache[viewer] = entries;

        if (viewer === followingCacheViewer) {
            followingCachedUsernames.add(
                username
            );
        }

        GM_setValue(
            followingCacheKey,
            cache
        );
    }

    function scanRepostObject(obj) {
        if (
            !obj ||
            typeof obj !== 'object'
        ) {
            return;
        }

        try {
            const legacy =
                obj.legacy;

            const tweetId =
                obj.rest_id ||
                legacy?.id_str;

            const tweetAuthor =
                getTimelineTweetUsername(obj);

            if (tweetId && tweetAuthor) {
                tweetAuthors.set(
                    String(tweetId),
                    tweetAuthor
                );
            }

            if (
                obj.rest_id &&
                legacy &&
                legacy.screen_name
            ) {
                usernamesById.set(
                    String(obj.rest_id),
                    String(legacy.screen_name)
                );

                const following =
                    typeof legacy.following === 'boolean'
                        ? legacy.following
                        : typeof obj.relationship_perspectives
                            ?.following === 'boolean'
                            ? obj.relationship_perspectives.following
                            : null;

                if (following !== null) {
                    const normalizedUsername =
                        String(legacy.screen_name)
                            .toLowerCase();

                    if (
                        !followingCachedUsernames.has(
                            normalizedUsername
                        )
                    ) {
                        followingByUsername.set(
                            normalizedUsername,
                            following
                        );
                    }
                }
            }

            if (
                legacy &&
                legacy.in_reply_to_screen_name
            ) {
                const replyId =
                    obj.rest_id ||
                    legacy.id_str;

                if (replyId) {
                    const normalizedReplyTarget = String(
                        legacy.in_reply_to_screen_name
                    ).toLowerCase();

                    const firstMention = String(
                        legacy.entities
                            ?.user_mentions?.[0]
                            ?.screen_name || ''
                    ).toLowerCase();

                    const hasLeadingMention =
                        firstMention &&
                        String(legacy.full_text || '')
                            .trimStart()
                            .toLowerCase()
                            .startsWith('@' + firstMention);

                    const effectiveReplyTarget =
                        hasLeadingMention &&
                        tweetAuthor &&
                        normalizedReplyTarget === tweetAuthor &&
                        firstMention !== tweetAuthor
                            ? firstMention
                            : normalizedReplyTarget;

                    replyTargets.set(
                        String(replyId),
                        effectiveReplyTarget
                    );

                    if (legacy.in_reply_to_status_id_str) {
                        replyParentIds.set(
                            String(replyId),
                            String(
                                legacy.in_reply_to_status_id_str
                            )
                        );
                    }
                }
            }

            if (
                legacy &&
                legacy.created_at &&
                legacy.retweeted_status_result
            ) {
                let original =
                    legacy
                        .retweeted_status_result
                        .result;

                if (
                    original &&
                    original.__typename ===
                        'TweetWithVisibilityResults'
                ) {
                    original =
                        original.tweet;
                }

                let id = null;

                if (original) {
                    if (original.rest_id) {
                        id =
                            original.rest_id;
                    }
                    else if (
                        original.legacy &&
                        original.legacy.id_str
                    ) {
                        id =
                            original.legacy.id_str;
                    }
                }

                if (id) {
                    const date =
                        new Date(
                            legacy.created_at
                        );

                    if (
                        !Number.isNaN(
                            date.getTime()
                        )
                    ) {
                        repostTimes.set(
                            String(id),
                            date
                        );
                    }
                }
            }

        } catch (e) {}

        if (Array.isArray(obj)) {
            for (const item of obj) {
                scanRepostObject(
                    item
                );
            }
        }
        else {
            for (
                const value of
                Object.values(obj)
            ) {
                if (
                    value &&
                    typeof value ===
                        'object'
                ) {
                    scanRepostObject(
                        value
                    );
                }
            }
        }
    }

    function formatRepostDate(date) {
        const y =
            String(
                date.getFullYear()
            ).slice(-2);

        const m =
            String(
                date.getMonth() + 1
            ).padStart(
                2,
                '0'
            );

        const d =
            String(
                date.getDate()
            ).padStart(
                2,
                '0'
            );

        const h =
            String(
                date.getHours()
            ).padStart(
                2,
                '0'
            );

        const min =
            String(
                date.getMinutes()
            ).padStart(
                2,
                '0'
            );

        return (
            y + '/' +
            m + '/' +
            d + ' · ' +
            h + ':' +
            min
        );
    }

    function removeRepostTimestamps() {
        document
            .querySelectorAll(
                '.x-repost-timestamp'
            )
            .forEach(
                element => {
                    element.remove();
                }
            );
    }

    function renderRepostTimestamps() {

        if (
            !isEnabled(
                userSettings
                    .showRepostTimestamp
            )
        ) {
            return;
        }

        if (
            repostTimes.size === 0
        ) {
            return;
        }

        const links =
            document.querySelectorAll(
                '[href*="/status/"]'
            );

        for (const link of links) {

            const href =
                link.getAttribute(
                    'href'
                );

            if (!href) {
                continue;
            }

            const match =
                href.match(
                    /\/status\/(\d+)/
                );

            if (!match) {
                continue;
            }

            const id =
                match[1];

            if (
                !repostTimes.has(id)
            ) {
                continue;
            }

            const cell =
                link.closest(
                    '[data-testid="cellInnerDiv"]'
                );

            if (!cell) {
                continue;
            }

            if (
                cell.querySelector(
                    '.x-repost-timestamp'
                )
            ) {
                continue;
            }

            const label =
                cell.querySelector(
                    '[data-testid="socialContext"]'
                );

            if (!label) {
                continue;
            }

            const time =
                document.createElement(
                    'span'
                );

            time.className =
                'x-repost-timestamp';

            time.textContent =
                ' · ' +
                formatRepostDate(
                    repostTimes.get(id)
                );

            time.style.color =
                'rgb(113, 118, 123)';

            time.style.fontSize =
                '13px';

            time.style.fontWeight =
                '400';
            if (isNewXUi()) {
                label.style.display = 'flex';
                label.style.alignItems = 'center';
                label.style.width = '100%';
                time.style.marginLeft = '0px';
                label.style.removeProperty('width');
            }

            time.style.whiteSpace =
                'nowrap';

            label.appendChild(
                time
            );
        }
    }

    function refreshRepostTimestamps() {

        if (
            isEnabled(
                userSettings
                    .showRepostTimestamp
            )
        ) {
            renderRepostTimestamps();
        }
        else {
            removeRepostTimestamps();
        }
    }

    function isAllProfileTimelineRequest(url) {
        const text = String(url || '');
        try {
            const path = new URL(text, location.href).pathname;
            if (!path.startsWith('/i/api/graphql/') || isNewXUi()) return false;
        } catch (_) {return false;}
        return (
            text.includes('UserTweetsAndReplies') ||
            /\/UserTweets(?:\?|$)/.test(text)
        );
    }

    const ORIGINALS_TIMELINE_FALLBACK_OPERATION_ID =
        'ZFKu1DFS63hgrkLzR3Hsdw';
    const ORIGINALS_TIMELINE_OPERATION_ID_KEY =
        'x-default-all-originals-timeline-operation-id';
    let originalsTimelineOperationId = String(
        GM_getValue(
            ORIGINALS_TIMELINE_OPERATION_ID_KEY,
            ORIGINALS_TIMELINE_FALLBACK_OPERATION_ID
        ) || ORIGINALS_TIMELINE_FALLBACK_OPERATION_ID
    );
    const TWEET_DETAIL_OPERATION_ID_KEY =
        'x-default-all-tweet-detail-operation-id';
    let tweetDetailOperationId = String(GM_getValue(
        TWEET_DETAIL_OPERATION_ID_KEY, 'dQDdKtt882nl-Km98FJGSQ'
    ) || 'dQDdKtt882nl-Km98FJGSQ');

    const standaloneMentionIds = new Set();

    const standaloneMentionProfiles = new Map();
    const mentionBridgeCells = new Map();
    const mentionReactEventBridgedCells = new WeakSet();
    const mentionSavedReactProps = new WeakMap();


















    const deletedNativeMentionIds = new Set();

    function getDeletedMentionRequestId(url,body) {
        if (!/\/DeleteTweet(?:\?|$)/.test(String(url || ''))) return '';
        try {
            const payload=typeof body==='string' ? JSON.parse(body) : null;
            const id=String(payload?.variables?.tweet_id || '');
            return /^\d+$/.test(id) ? id : '';
        }
        catch (_) { return ''; }
    }

    function applySuccessfulMentionDeletion(id,json) {
        if (!id || !json?.data?.delete_tweet || json?.errors?.length ||
            (!standaloneMentionIds.has(id) && !nativeMentionShells.has(id))) return false;
        deletedNativeMentionIds.add(id);
        standaloneMentionIds.delete(id);
        standaloneMentionProfiles.delete(id);
        nativeMentionElements.delete(id);
        mentionBridgeCells.delete(id);
        const shell=nativeMentionShells.get(id);
        nativeMentionShells.delete(id);
        nativeMentionPortalList=nativeMentionPortalList.filter(portal=>portal.key!=='standalone-portal-'+id);
        nativeMentionPortalSignature='';
        if (nativeMentionHost?._reactInternals?.return) nativeMentionHost.forceUpdate();
        shell?.remove();
        resetNativeMentionLayout();
        layoutNativeMentionPortals();

        return true;
    }

    function hydrateStandaloneOriginals(json,profile,store,allowPhotos=false) {
        const state=store.getState();
        const knownTweets=state?.entities?.tweets?.entities || {};
        const knownUsers=state?.entities?.users?.entities || {};
        const tweets={},users={};
        const sample=Object.values(knownTweets).find(tweet=>tweet?.created_at);
        const normalizeTweet=(raw,depth=0)=>{
            const tweet=unwrapTimelineTweet(raw);
            const id=String(tweet?.rest_id || tweet?.legacy?.id_str || '');
            if (!/^\d+$/.test(id) || !tweet?.legacy || depth>4 || deletedNativeMentionIds.has(id)) return '';
            if (knownTweets[id] || tweets[id]) return id;
            const author=tweet.core?.user_results?.result;
            const authorId=String(author?.rest_id || author?.legacy?.id_str || '');
            if (!/^\d+$/.test(authorId)) return '';
            if (!knownUsers[authorId] && !users[authorId]) {
                const user={...author.legacy,id_str:authorId};
                if (author.core?.name) user.name=author.core.name;
                if (author.core?.screen_name) user.screen_name=author.core.screen_name;
                if (author.avatar?.image_url) user.profile_image_url_https=author.avatar.image_url;
                if (typeof author.privacy?.protected==='boolean') user.protected=author.privacy.protected;
                for(const key of ['is_blue_verified','profile_image_shape','affiliates_highlighted_label']) {
                    if (key in author) user[key]=author[key];
                }
                users[authorId]=user;
            }
            const normalized={...tweet.legacy,id_str:id,user:authorId,
                text:tweet.legacy.full_text || tweet.legacy.text || ''};
            for(const key of ['edit_control','is_translatable','has_super_follower','grok_analysis_button',
                'grok_annotations','cashtag_attachments','views','note_tweet','birdwatch_pivot','unmention_data']) {
                if (key in tweet) normalized[key]=tweet[key];
            }
            if (tweet.legacy.in_reply_to_user_id_str) normalized.in_reply_to_user=String(tweet.legacy.in_reply_to_user_id_str);
            if (sample && typeof sample.created_at==='number') {
                const date=Date.parse(tweet.legacy.created_at || '');
                if (Number.isFinite(date)) normalized.created_at=date;
            } else if (sample?.created_at instanceof Date) {
                normalized.created_at=new Date(tweet.legacy.created_at);
            }
            tweets[id]=normalized;
            for(const [field,result] of [['quoted_status',tweet.quoted_status_result],['retweeted_status',tweet.legacy.retweeted_status_result || tweet.retweeted_status_result]]) {
                if (!result?.result) continue;
                const relatedId=normalizeTweet(result.result,depth+1);
                if (relatedId) normalized[field]=relatedId;
            }
            return id;
        };
        for(const entry of getShortThreadEntries(json)) {
            if (!allowPhotos && !isStandaloneProfileMentionEntry(entry,profile)) continue;
            for(const content of getTimelineEntryItemContents(entry)) normalizeTweet(getTimelineItemTweet(content));
        }
        const ids=Object.keys(tweets);
        if (!ids.length) return false;
        store.dispatch({type:'rweb/entities/ADD_ENTITIES',payload:{tweets,users}});

        return true;
    }

    const nativeStandaloneBootstrap = new Map();
    const nativeStandaloneFeatureNames = [
        'rweb_video_screen_enabled','rweb_cashtags_enabled',
        'profile_label_improvements_pcf_label_in_post_enabled','responsive_web_profile_redirect_enabled',
        'rweb_tipjar_consumption_enabled','verified_phone_label_enabled',
        'creator_subscriptions_tweet_preview_api_enabled','responsive_web_graphql_timeline_navigation_enabled',
        'premium_content_api_read_enabled','communities_web_enable_tweet_community_results_fetch',
        'c9s_tweet_anatomy_moderator_badge_enabled','responsive_web_grok_analyze_button_fetch_trends_enabled',
        'responsive_web_grok_analyze_post_followups_enabled','rweb_cashtags_composer_attachment_enabled',
        'responsive_web_jetfuel_frame','rweb_sports_post_context_enabled','x_elections_post_context_enabled',
        'responsive_web_grok_share_attachment_enabled','responsive_web_grok_annotations_enabled',
        'articles_preview_enabled','responsive_web_edit_tweet_api_enabled',
        'rweb_conversational_replies_downvote_enabled','graphql_is_translatable_rweb_tweet_is_translatable_enabled',
        'view_counts_everywhere_api_enabled','longform_notetweets_consumption_enabled',
        'responsive_web_twitter_article_tweet_consumption_enabled','content_disclosure_indicator_enabled',
        'content_disclosure_ai_generated_indicator_enabled','responsive_web_grok_show_grok_translated_post',
        'responsive_web_grok_analysis_button_from_backend','post_ctas_fetch_enabled',
        'freedom_of_speech_not_reach_fetch_enabled','standardized_nudges_misinfo',
        'tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled',
        'longform_notetweets_rich_text_read_enabled','longform_notetweets_inline_media_enabled',
        'responsive_web_nested_quote_preview_enabled','responsive_web_grok_image_annotation_enabled',
        'responsive_web_grok_imagine_annotation_enabled','responsive_web_made_on_x_label_enabled',
        'responsive_web_grok_community_note_auto_translation_is_enabled','responsive_web_enhance_cards_enabled'
    ];

    function findNativeMentionStore(start) {
        for (const article of start ? [start] : document.querySelectorAll('article[data-testid="tweet"]')) {
            for(let fiber=getMentionFiber(article),depth=0;fiber && depth<100;fiber=fiber.return,depth++) {
                const store=fiber.memoizedProps?.store || fiber.memoizedProps?.value?.store || fiber.stateNode?.context?.store;
                if (typeof store?.getState==='function' && typeof store?.dispatch==='function') return store;
            }
        }
        return null;
    }

    function startNativeStandaloneBootstrap(profile) {
        if (nativeStandaloneBootstrap.has(profile)) return true;
        const store=findNativeMentionStore();
        if (!store) return false;
        const users=store.getState()?.entities?.users?.entities || {};
        const match=Object.entries(users).find(([,user])=>
            String(user?.screen_name || user?.legacy?.screen_name || user?.core?.screen_name || '').toLowerCase()===profile);
        if (!match) return false;
        const userId=String(match[1]?.id_str || match[0]);
        let extra=null;
        try { store.dispatch((_dispatch,_getState,value)=>{extra=value;}); }
        catch (_) { return false; }
        let api;
        try { api=extra?.api; }
        catch (_) { return false; }
        if (typeof api?.apiClient?.graphQL!=='function') return false;
        const state={status:'loading',userId};
        nativeStandaloneBootstrap.set(profile,state);

        const features={};
        for(const name of nativeStandaloneFeatureNames) {
            try { features[name]=Boolean(extra?.featureSwitches?.getValue(name)); }
            catch (_) { features[name]=false; }
        }
        const variables={userId,count:100,includePromotedContent:true,
            withQuickPromoteEligibilityTweetFields:true,withVoice:true};
        const operation={queryId:originalsTimelineOperationId,
            operationName:'UserOriginalsTimeline',operationType:'query',
            metadata:{featureSwitches:nativeStandaloneFeatureNames,fieldToggles:['withArticlePlainText']}};

        Promise.resolve().then(()=>api.apiClient.graphQL(operation,variables,undefined,{
            fieldToggles:{withArticlePlainText:false}
        })).then(async response=>{
            let json=response;
            if (typeof response?.json==='function') json=await response.json();
            else if (response?.body?.data) json=response.body;
            else if (response?.data?.data) json=response.data;
            if (json?.user || json?.user_result_by_screen_name) json={data:json};
            const instructions=getProfileTimelineInstructions(json);
            state.status=instructions.length ? 'loaded' : 'unrecognized-response';
            hydrateStandaloneOriginals(json,profile,store);
            registerStandaloneOriginals(json,profile);
            const ids=[...standaloneMentionIds].filter(id=>standaloneMentionProfiles.get(id)===profile);
            state.candidateCount=ids.length;


        }).catch(error=>{
            state.status='error';

        });
        return true;
    }

    const standaloneRequestsByProfile = new Map();
    const standaloneRecoveryByProfile = new Map();
    let standaloneRecoveryRoute = '';

    function getStandaloneRequestProfile() {
        const match=location.pathname.match(/^\/([A-Za-z0-9_]{1,15})(?:\/(?:all|with_replies))?\/?$/);
        return match && isProfileUsername(match[1]) ? match[1].toLowerCase() : '';
    }

    function rememberStandaloneRequest(requestUrl, requestInput, requestInit) {
        if (!isAllProfileTimelineRequest(requestUrl)) return;
        const profile=getStandaloneRequestProfile();
        if (!profile) return;
        try {
            const url=new URL(requestUrl,location.origin);
            const variables=JSON.parse(url.searchParams.get('variables') || '{}');
            if (!variables.userId || variables.cursor) return;
            const headers=requestInit?.headers || requestInput?.headers;
            standaloneRequestsByProfile.set(profile,{
                url:String(requestUrl),init:{headers,credentials:'include'}
            });

        }
        catch (_) {}
    }

    function registerStandaloneOriginals(json,profile) {
        if (!profile || !json) return;
        const ids=[];
        for (const entry of getShortThreadEntries(json)) {
            if (!isStandaloneProfileMentionEntry(entry,profile)) continue;
            for (const id of getTimelineEntryTweetIds(entry)) {
                standaloneMentionIds.add(id);
                standaloneMentionProfiles.set(id,profile);
                ids.push(id);
            }
        }

    }

    function recoverStandaloneCandidatesOnReplies() {
        const match=location.pathname.match(/^\/([A-Za-z0-9_]{1,15})\/with_replies\/?$/);
        if (!match) { standaloneRecoveryRoute='';return; }
        const profile=match[1].toLowerCase();
        if (standaloneRecoveryRoute===profile) return;
        const request=standaloneRequestsByProfile.get(profile);
        if (!request) {
            if (startNativeStandaloneBootstrap(profile)) standaloneRecoveryRoute=profile;
            return;
        }
        standaloneRecoveryRoute=profile;
        if ([...standaloneMentionProfiles.values()].includes(profile) || standaloneRecoveryByProfile.has(profile)) return;

        const promise=fetchOriginalsTimelineForReplies(request.url,request.url,request.init,profile)
            .then(json=>{

            }).finally(()=>standaloneRecoveryByProfile.delete(profile));
        standaloneRecoveryByProfile.set(profile,promise);
    }

    const nativeMentionLayoutStates = new Map();

    function isMentionMenuOpen() {
        return Boolean(document.querySelector('[role="menu"], [data-testid="Dropdown"]'));
    }

    function resetNativeMentionLayout() {
        for (const [parent, state] of nativeMentionLayoutStates) {
            for (const [cell, record] of state.translations) {
                if (cell.style.translate === record.applied) cell.style.translate = record.original;
            }
            if (parent.style.minHeight === state.lastWrittenHeight) parent.style.minHeight = state.originalMinHeight;
        }
        nativeMentionLayoutStates.clear();
    }

    function layoutNativeMentionPortals() {
        if (!/\/with_replies\/?$/.test(location.pathname) || isMentionMenuOpen()) return;
        const cells = [...nativeMentionShells.entries()]
            .filter(([,cell])=>cell.isConnected)
            .sort(([a],[b])=>a.length===b.length ? b.localeCompare(a) : b.length-a.length);
        const parent = cells[0]?.[1]?.parentElement;
        if (!parent || cells.some(([,cell])=>cell.parentElement!==parent)) return;
        const shellSet = new Set(cells.map(([,cell])=>cell));
        const nativeCells = [...parent.children].filter(cell=>
            !shellSet.has(cell) && cell.matches('[data-testid="cellInnerDiv"], li[data-index]'));
        const parseY = cell => {
            const match=String(cell.style.transform||'').match(/translateY\((-?[\d.]+)px\)/);
            return match ? Number(match[1]) : null;
        };
        let state=nativeMentionLayoutStates.get(parent);
        if (!state) {
            const ys=nativeCells.map(parseY).filter(y=>y!==null);
            if (!ys.length) return;
            state={anchorY:Math.min(...ys),heights:new Map(),translations:new Map(),
                originalMinHeight:parent.style.minHeight,lastWrittenHeight:null,appliedTranslate:''};
            nativeMentionLayoutStates.set(parent,state);
        }
        for (const [id,cell] of cells) {
            const height=Math.ceil(cell.getBoundingClientRect().height || cell.scrollHeight || 0);
            if (height>0) state.heights.set(id,height);
            if (!state.heights.has(id)) return;
        }
        let nextY=state.anchorY;
        for (const [id,cell] of cells) {
            cell.style.translate='';
            cell.style.transform='translateY('+nextY+'px)';
            nextY+=state.heights.get(id);
        }
        const offset=nextY-state.anchorY;
        const applied='0px '+offset+'px';
        for (const cell of nativeCells) {
            const y=parseY(cell);
            if (y===null || y<state.anchorY) continue;
            if (!state.translations.has(cell)) state.translations.set(cell,{original:cell.style.translate || '',applied:null});
            const record=state.translations.get(cell);
            if (record.original) continue;
            cell.style.translate=applied;
            record.applied=applied;
        }
        state.appliedTranslate=applied;
        if (parent.style.minHeight!==state.lastWrittenHeight) state.originalMinHeight=parent.style.minHeight;
        const base=parseFloat(state.originalMinHeight);
        if (Number.isFinite(base)) {
            state.lastWrittenHeight=(base+offset)+'px';
            parent.style.minHeight=state.lastWrittenHeight;
        }
    }

    const nativeMentionElements = new Map();
    const nativeMentionShells = new Map();
    let nativeMentionHost = null;
    let nativeMentionHostRender = null;
    let nativeMentionRenderWrapper = null;
    let nativeMentionPortalList = [];
    let nativeMentionPortalSignature = '';


    function getMentionFiber(element) {
        if (!element) return null;
        const key = Object.getOwnPropertyNames(element).find(name =>
            name.startsWith('__reactFiber$') || name.startsWith('__reactInternalInstance$'));
        return key ? element[key] : null;
    }

    function findMentionReactElementTag(fiber) {
        for (let parent = fiber?.return, depth = 0; parent && depth < 12; parent = parent.return, depth++) {
            const children = parent.memoizedProps?.children;
            const values = Array.isArray(children) ? children : [children];
            for (const child of values) {
                if (child && typeof child === 'object' && child.$$typeof && 'type' in child) return child.$$typeof;
            }
        }
        return null;
    }

    function releaseNativeMentionHost() {
        resetNativeMentionLayout();
        const host = nativeMentionHost;
        const original = nativeMentionHostRender;
        const wrapper = nativeMentionRenderWrapper;
        nativeMentionHost = null;
        nativeMentionHostRender = null;
        nativeMentionRenderWrapper = null;
        nativeMentionPortalList = [];
        nativeMentionPortalSignature = '';
        if (host && host.render === wrapper) {
            host.render = original;
            if (host._reactInternals?.return) host.forceUpdate();
        }
        for (const shell of nativeMentionShells.values()) shell.remove();
        nativeMentionShells.clear();
    }

    function refreshNativeMentionPortals() {
        const allMatch = location.pathname.match(/^\/([A-Za-z0-9_]{1,15})\/all\/?$/);
        if (allMatch) {
            if (nativeMentionHost) releaseNativeMentionHost();
            for (const id of standaloneMentionIds) {
                if (standaloneMentionProfiles.get(id) !== allMatch[1].toLowerCase()) continue;
                const link = document.querySelector(`a[href*="/status/${id}"]`);
                const article = link?.closest('article[data-testid="tweet"]');
                let candidate = null;
                for (let fiber = getMentionFiber(article), depth = 0; fiber && depth < 60; fiber = fiber.return, depth++) {
                    if (String(fiber.memoizedProps?.tweetId || '') === id && typeof fiber.type !== 'string') candidate = fiber;
                }
                if (!candidate) continue;
                const tag = findMentionReactElementTag(candidate);
                if (!tag) continue;
                const props = {...candidate.memoizedProps};
                delete props.ref;
                nativeMentionElements.set(id, {
                    $$typeof:tag, type:candidate.type, key:'native-standalone-'+id,
                    ref:null, props, _owner:null
                });
            }
            return;
        }
        const repliesMatch = location.pathname.match(/^\/([A-Za-z0-9_]{1,15})\/with_replies\/?$/);
        if (!repliesMatch) {
            if (nativeMentionHost) releaseNativeMentionHost();
            return;
        }
        const profile = repliesMatch[1].toLowerCase();
        const ids = [...standaloneMentionIds].filter(id =>
            standaloneMentionProfiles.get(id) === profile);
        if (!ids.length) return;
        if (nativeMentionHost && isMentionMenuOpen()) return;
        const nativeArticle = [...document.querySelectorAll('article[data-testid="tweet"]')].find(article => {
            const cell = article.closest('[data-testid="cellInnerDiv"], li[data-index]');
            return getMentionFiber(article) && !cell?.dataset?.xNativeMentionPortal && !cell?.dataset?.xReactEventBridge;
        });
        if (!nativeArticle) return;
        let template = null;
        for (let fiber=getMentionFiber(nativeArticle),depth=0;fiber && depth<60;fiber=fiber.return,depth++) {
            if (fiber.memoizedProps?.tweetId && typeof fiber.type !== 'string') template=fiber;
        }
        if (template) {
            const tag=findMentionReactElementTag(template);
            if (tag) for (const id of ids) {
                if (nativeMentionElements.has(id)) continue;
                const props={tweetId:id,withActions:true,withActionsDisabled:false};
                for (const key of ['withInlineMedia','withCardLinks','withSocialContext',
                    'withUserPresence','withElectionsPostContext','withSportsPostContext',
                    'tweetContext','tweetTextSize','displayBlocked']) {
                    if (key in template.memoizedProps) props[key]=template.memoizedProps[key];
                }
                nativeMentionElements.set(id,{
                    $$typeof:tag,type:template.type,key:'native-standalone-'+id,
                    ref:null,props,_owner:null
                });

            }
        }
        const renderableIds=ids.filter(id=>nativeMentionElements.has(id));
        if (!renderableIds.length) return;
        let host = nativeMentionHost?._reactInternals?.return ? nativeMentionHost : null;
        for (let fiber=getMentionFiber(nativeArticle),depth=0;fiber && depth<100;fiber=fiber.return,depth++) {
            const instance=fiber.stateNode;
            if (typeof instance?.render === 'function' && typeof instance?.forceUpdate === 'function' &&
                fiber.memoizedProps?.namespace && fiber.memoizedProps?.data?.profile_id && !nativeMentionHost?._reactInternals?.return) host=instance;
        }
        if (!host) {

            return;
        }
        if (nativeMentionHost && nativeMentionHost !== host) releaseNativeMentionHost();
        if (!nativeMentionHost) {
            nativeMentionHost=host;
            nativeMentionHostRender=host.render;
            const original=host.render;
            nativeMentionRenderWrapper=function(...args) {
                const output=original.apply(this,args);
                return nativeMentionPortalList.length ? [output,...nativeMentionPortalList] : output;
            };
            host.render=nativeMentionRenderWrapper;
        }
        const referenceCell=nativeArticle.closest('[data-testid="cellInnerDiv"], li[data-index]');
        if (!referenceCell?.parentElement) return;
        for (const id of renderableIds) {
            const link=document.querySelector(`a[href*="/status/${id}"]`);
            const existing=link?.closest('[data-testid="cellInnerDiv"], li[data-index]');
            if (existing && !existing.dataset.xReactEventBridge && !existing.dataset.xNativeMentionPortal) continue;
            if (nativeMentionShells.get(id)?.isConnected) continue;
            const source=existing || mentionBridgeCells.get(id) || referenceCell;
            if (!source) continue;
            const shell=document.createElement('div');
            shell.className=source.className;
            shell.setAttribute('data-testid','cellInnerDiv');
            shell.style.cssText='position:absolute;top:0;left:0;right:0;width:100%;'+
                'display:flex;flex-direction:column;opacity:1;visibility:visible;'+
                'filter:none;content-visibility:visible;pointer-events:auto;';

            shell.dataset.xNativeMentionPortal=id;
            shell.classList.remove('x-hidden-other-mention','x-hidden-all-reply-link');
            shell.style.visibility='';
            shell.style.transform=referenceCell.style.transform;
            referenceCell.parentElement.insertBefore(shell,referenceCell);
            if (existing?.dataset.xReactEventBridge) existing.remove();
            nativeMentionShells.set(id,shell);
            mentionBridgeCells.set(id,shell);
        }
        const portalIds=renderableIds.filter(id=>nativeMentionShells.get(id)?.isConnected);
        const signature=profile+'|'+portalIds.join(',');
        if (signature===nativeMentionPortalSignature) return;
        nativeMentionPortalSignature=signature;
        nativeMentionPortalList=portalIds.map(id=>({
            $$typeof:Symbol.for('react.portal'),key:'standalone-portal-'+id,
            children:nativeMentionElements.get(id),containerInfo:nativeMentionShells.get(id),implementation:null
        }));

        host.forceUpdate();
    }

    setInterval(function () {
        try { recoverStandaloneCandidatesOnReplies(); refreshNativeMentionPortals(); }
        catch (error) {}
        for (const id of standaloneMentionIds) {
            const link = document.querySelector(
                `a[href*="/status/${id}"]`
            );
            const cell = link?.closest(
                '[data-testid="cellInnerDiv"], li[data-index]'
            );



            const profileUsername =
                standaloneMentionProfiles.get(id) || '';

            if (
                /^\/[A-Za-z0-9_]{1,15}\/all\/?$/.test(
                    location.pathname
                ) &&
                cell
            ) {
                for (const element of [
                    cell,
                    ...cell.querySelectorAll('*')
                ]) {
                    const reactKey = Object.getOwnPropertyNames(
                        element
                    ).find(name => name.startsWith('__reactProps$'));
                    if (reactKey && element[reactKey]) {
                        mentionSavedReactProps.set(
                            element,
                            element[reactKey]
                        );
                    }
                }
                mentionBridgeCells.set(id, cell);
            }

            if (
                location.pathname.toLowerCase() ===
                    '/' + profileUsername + '/with_replies' &&
                !nativeMentionElements.has(id) &&
                !link
            ) {
                const savedCell = mentionBridgeCells.get(id);
                const timelineCells = Array.from(
                    document.querySelectorAll(
                        '[data-testid="cellInnerDiv"]'
                    )
                );
                const referenceCell = timelineCells.find(candidate =>
                    candidate.querySelector(
                        'article[data-testid="tweet"]'
                    )
                );

                if (
                    savedCell &&
                    !savedCell.isConnected &&
                    referenceCell?.parentElement
                ) {
                    savedCell.classList.remove(
                        'x-hidden-other-mention',
                        'x-hidden-all-reply-link'
                    );
                    referenceCell.parentElement.insertBefore(
                        savedCell,
                        referenceCell
                    );

                    if (!mentionReactEventBridgedCells.has(savedCell)) {
                        mentionReactEventBridgedCells.add(savedCell);
                        savedCell.dataset.xReactEventBridge = 'true';

                        const getReactProps = element => {
                            if (!element) return null;
                            const key = Object.getOwnPropertyNames(
                                element
                            ).find(name =>
                                name.startsWith('__reactProps$')
                            );
                            return (
                                (key ? element[key] : null) ||
                                mentionSavedReactProps.get(element) ||
                                null
                            );
                        };

                        const makeEventProxy = (
                            event,
                            currentTarget
                        ) => new Proxy(event, {
                            get: function (target, property) {
                                if (property === 'currentTarget') {
                                    return currentTarget;
                                }
                                if (property === 'nativeEvent') {
                                    return target;
                                }
                                const value = Reflect.get(
                                    target,
                                    property,
                                    target
                                );
                                return typeof value === 'function'
                                    ? value.bind(target)
                                    : value;
                            }
                        });

                        const forwardReactEvent = (
                            event,
                            handlerNames
                        ) => {
                            let element = event.target;

                            while (
                                element &&
                                savedCell.contains(element)
                            ) {
                                const props = getReactProps(element);

                                for (const name of handlerNames) {
                                    const handler = props?.[name];
                                    if (typeof handler !== 'function') {
                                        continue;
                                    }

                                    try {
                                        handler(makeEventProxy(
                                            event,
                                            element
                                        ));

                                    }
                                    catch (error) {

                                    }
                                    return;
                                }

                                if (element === savedCell) break;
                                element = element.parentElement;
                            }
                        };

                        savedCell.addEventListener(
                            'click',
                            event => forwardReactEvent(
                                event,
                                ['onClick']
                            ),
                            true
                        );
                        savedCell.addEventListener(
                            'mouseover',
                            event => forwardReactEvent(
                                event,
                                ['onMouseOver', 'onMouseEnter']
                            ),
                            true
                        );
                        savedCell.addEventListener(
                            'mouseout',
                            event => forwardReactEvent(
                                event,
                                ['onMouseOut', 'onMouseLeave']
                            ),
                            true
                        );
                        savedCell.addEventListener(
                            'pointerover',
                            event => forwardReactEvent(
                                event,
                                ['onPointerOver', 'onPointerEnter']
                            ),
                            true
                        );
                        savedCell.addEventListener(
                            'pointerout',
                            event => forwardReactEvent(
                                event,
                                ['onPointerOut', 'onPointerLeave']
                            ),
                            true
                        );
                        savedCell.addEventListener(
                            'focusin',
                            event => forwardReactEvent(
                                event,
                                ['onFocus']
                            ),
                            true
                        );
                        savedCell.addEventListener(
                            'focusout',
                            event => forwardReactEvent(
                                event,
                                ['onBlur']
                            ),
                            true
                        );
                    }

                    const parseTranslateY = element => {
                        const transform =
                            element?.style?.transform || '';
                        const match = transform.match(
                            /translateY\((-?[\d.]+)px\)/
                        );
                        return match ? Number(match[1]) : null;
                    };

                    const referenceY =
                        parseTranslateY(referenceCell);

                    if (referenceY !== null) {
                        savedCell.style.transform =
                            `translateY(${referenceY}px)`;
                    }

                    savedCell.style.visibility = 'hidden';

                    requestAnimationFrame(function () {
                        const bridgeHeight = Math.ceil(
                            savedCell.getBoundingClientRect().height ||
                            savedCell.scrollHeight ||
                            0
                        );

                        savedCell.style.visibility = '';


                    });
                }
            }





        }

        layoutNativeMentionPortals();

    }, 80);

    function rememberOriginalsTimelineOperationId(url) {
        const detailMatch = String(url || '').match(
            /\/i\/api\/graphql\/([A-Za-z0-9_-]+)\/TweetDetail(?:\?|$)/
        );
        if (detailMatch && detailMatch[1] !== tweetDetailOperationId) {
            tweetDetailOperationId = detailMatch[1];
            GM_setValue(TWEET_DETAIL_OPERATION_ID_KEY, tweetDetailOperationId);
        }
        const match = String(url || '').match(
            /\/i\/api\/graphql\/([^/]+)\/UserOriginalsTimeline(?:\?|$)/
        );
        const operationId = String(match?.[1] || '');

        if (
            !operationId ||
            !/^[A-Za-z0-9_-]+$/.test(operationId) ||
            operationId === originalsTimelineOperationId
        ) {
            return;
        }

        originalsTimelineOperationId = operationId;
        GM_setValue(
            ORIGINALS_TIMELINE_OPERATION_ID_KEY,
            operationId
        );
    }

    function isRepliesProfileTimelineRequest(url) {
        return String(url || '')
            .includes('UserTweetsAndReplies');
    }

    function shouldAddStandaloneMentionsToReplies(url) {
        if (!isAllProfileTimelineRequest(url)) {
            return false;
        }

        if (!/^\/[A-Za-z0-9_]{1,15}\/(?:all|with_replies)\/?$/.test(
            location.pathname
        )) {

            return false;
        }

        try {
            const requestUrl = new URL(url, location.origin);
            const variables = JSON.parse(
                requestUrl.searchParams.get('variables') || '{}'
            );
            const allowed =
                Boolean(variables.userId) && !variables.cursor;

            return allowed;
        }
        catch (e) {

            return false;
        }
    }

    function buildOriginalsTimelineUrl(repliesUrl) {
        try {
            const url = new URL(repliesUrl, location.origin);
            const variables = JSON.parse(
                url.searchParams.get('variables') || '{}'
            );

            if (!variables.userId) return '';

            url.pathname =
                '/i/api/graphql/' +
                originalsTimelineOperationId +
                '/UserOriginalsTimeline';

            url.searchParams.set(
                'variables',
                JSON.stringify({
                    userId: String(variables.userId),
                    count: 100,
                    includePromotedContent: true,
                    withQuickPromoteEligibilityTweetFields: true,
                    withVoice: true
                })
            );

            return url.toString();
        }
        catch (e) {
            return '';
        }
    }

    function isProfileMetadataRequest(url) {
        return String(url || '').includes('UserByScreenName');
    }

    function rememberProfilePinnedMetadata(json) {
        const user =
            json?.data?.user?.result ||
            json?.data?.user_result_by_screen_name?.result;

        if (!user) return false;

        const profileUsername = String(
            user?.legacy?.screen_name ||
            user?.core?.screen_name ||
            ''
        ).toLowerCase();

        const pinnedIds =
            user?.pinned_items?.tweet_ids_str ||
            user?.legacy?.pinned_tweet_ids_str;

        if (!profileUsername || !Array.isArray(pinnedIds)) {
            return false;
        }

        const target = getPinnedAllTweetIds(profileUsername);
        let changed = false;

        for (const id of pinnedIds) {
            const value = String(id || '');
            if (!value || target.has(value)) continue;
            target.add(value);
            changed = true;
        }

        return changed;
    }

    function isTimelineRequest(url) {
        if (
            typeof url !== 'string'
        ) {
            return false;
        }

        return url.includes('/graphql/') && (
            /timeline/i.test(url) ||
            /\/(?:UserTweets|UserTweetsAndReplies|UserOriginalsTimeline|TweetDetail)(?:\?|$)/
                .test(url)
        );
    }

    function unwrapTimelineTweet(result) {
        let tweet = result;

        while (
            tweet &&
            tweet.__typename ===
                'TweetWithVisibilityResults'
        ) {
            tweet = tweet.tweet;
        }

        return tweet;
    }

    function getTimelineItemTweet(itemContent) {
        return unwrapTimelineTweet(
            itemContent
                ?.tweet_results
                ?.result
        );
    }

    function getTimelineTweetUsername(tweet) {
        return String(
            tweet
                ?.core
                ?.user_results
                ?.result
                ?.legacy
                ?.screen_name ||
            tweet
                ?.core
                ?.user_results
                ?.result
                ?.core
                ?.screen_name ||
            ''
        ).toLowerCase();
    }

    function getTimelineTweetTarget(
        tweet,
        profileUsername = '',
        authenticatedUsername = ''
    ) {
        const legacy = tweet?.legacy;

        if (!legacy) {
            return '';
        }

        const firstMention =
            legacy.entities
                ?.user_mentions?.[0]
                ?.screen_name || '';

        const normalizedFirstMention =
            String(firstMention).toLowerCase();

        const hasLeadingMention =
            normalizedFirstMention &&
            String(legacy.full_text || '')
                .trimStart()
                .toLowerCase()
                .startsWith(
                    '@' + normalizedFirstMention
                );

        const replyTarget = String(
            legacy.in_reply_to_screen_name || ''
        ).toLowerCase();

        if (replyTarget) {
            if (
                hasLeadingMention &&
                (
                    replyTarget === profileUsername ||
                    replyTarget === authenticatedUsername
                ) &&
                normalizedFirstMention !== profileUsername &&
                normalizedFirstMention !== authenticatedUsername
            ) {
                return normalizedFirstMention;
            }

            return replyTarget;
        }

        if (
            hasLeadingMention
        ) {
            return normalizedFirstMention;
        }

        return '';
    }

    const hiddenAllTweetIdsByContext =
        new Map();

    const markedAllRootTweetIdsByContext =
        new Map();

    const pinnedAllTweetIdsByProfile =
        new Map();

    const pinnedAllEntriesByProfile =
        new Map();

    const pinnedAllEntriesByUserId =
        new Map();

    const responseOnlyMentionFilterProfiles =
        new Set();

    const ownLongConversationEntriesByProfile =
        new Map();

    function getPinnedAllTweetIds(profileUsername) {
        const key = String(profileUsername || '').toLowerCase();
        if (!pinnedAllTweetIdsByProfile.has(key)) {
            pinnedAllTweetIdsByProfile.set(key, new Set());
        }
        return pinnedAllTweetIdsByProfile.get(key);
    }

    function getPinnedAllEntries(profileUsername) {
        const key = String(profileUsername || '').toLowerCase();
        return pinnedAllEntriesByProfile.get(key) || [];
    }

    function getAllTimelineRequestContext(requestUrl) {
        try {
            const url = new URL(requestUrl, location.origin);
            const rawVariables =
                url.searchParams.get('variables');
            const variables = rawVariables
                ? JSON.parse(rawVariables)
                : {};

            return {
                userId: String(variables?.userId || ''),
                hasCursor: Boolean(variables?.cursor)
            };
        }
        catch (e) {
            return {
                userId: '',
                hasCursor: false
            };
        }
    }

    function getHiddenAllTweetIds(
        profileUsername,
        authenticatedUsername
    ) {
        const key =
            profileUsername + '|' +
            authenticatedUsername;

        if (!hiddenAllTweetIdsByContext.has(key)) {
            hiddenAllTweetIdsByContext.set(
                key,
                new Set()
            );
        }

        return hiddenAllTweetIdsByContext.get(key);
    }

    function getMarkedAllRootTweetIds(
        profileUsername,
        authenticatedUsername
    ) {
        const key =
            profileUsername + '|' +
            authenticatedUsername;

        if (!markedAllRootTweetIdsByContext.has(key)) {
            markedAllRootTweetIdsByContext.set(
                key,
                new Set()
            );
        }

        return markedAllRootTweetIdsByContext.get(key);
    }

    function getTimelineEntryItemContents(entry) {
        const content = entry?.content;

        if (!content) {
            return [];
        }

        return Array.isArray(content.items)
            ? content.items.map(
                item => item?.item?.itemContent
            )
            : content.itemContent
                ? [content.itemContent]
                : [];
    }

    function getProfileTimelineInstructions(json) {
        const instructions =
            json
                ?.data
                ?.user
                ?.result
                ?.timeline
                ?.timeline
                ?.instructions ||
            json
                ?.data
                ?.user_result_by_screen_name
                ?.result
                ?.profile_with_replies_timeline_v2
                ?.timeline
                ?.instructions;

        return Array.isArray(instructions)
            ? instructions
            : [];
    }

    function getTimelineEntryTweetIds(entry) {
        const ids = [];

        for (const itemContent of
            getTimelineEntryItemContents(entry)) {
            const tweet = getTimelineItemTweet(itemContent);
            const id = String(
                tweet?.rest_id ||
                tweet?.legacy?.id_str ||
                ''
            );
            if (id) ids.push(id);
        }

        return ids;
    }

    function getTimelineEntryNewestTime(entry) {
        let newest = 0;

        for (const itemContent of
            getTimelineEntryItemContents(entry)) {
            const tweet = getTimelineItemTweet(itemContent);
            const value = Date.parse(
                tweet?.legacy?.created_at || ''
            );
            if (Number.isFinite(value)) {
                newest = Math.max(newest, value);
            }
        }

        return newest;
    }

    function buildTweetDetailUrl(requestUrl, rootTweetId) {
        if (!tweetDetailOperationId || !rootTweetId) return '';

        try {
            const source = new URL(requestUrl, location.origin);
            const features = source.searchParams.get('features') || '{}';
            const variables = {
                focalTweetId: String(rootTweetId),
                referrer: 'profile',
                with_rux_injections: false,
                rankingMode: 'Relevance',
                includePromotedContent: true,
                withCommunity: true,
                withQuickPromoteEligibilityTweetFields: true,
                withBirdwatchNotes: true,
                withVoice: true
            };
            const fieldToggles = {
                withPayments: false,
                withDmBlocks: false,
                withArticleRichContentState: true,
                withArticlePlainText: false,
                withArticleSummaryText: true,
                withArticleVoiceOver: true,
                withGrokAnalyze: false,
                withDisallowedReplyControls: false
            };
            const url = new URL(
                '/i/api/graphql/' + tweetDetailOperationId + '/TweetDetail',
                location.origin
            );
            url.searchParams.set('variables', JSON.stringify(variables));
            url.searchParams.set('features', features);
            url.searchParams.set(
                'fieldToggles',
                JSON.stringify(fieldToggles)
            );
            return url.href;
        }
        catch (e) {
            return '';
        }
    }

    function getOwnConversationKey(entry, profileUsername) {
        if (!Array.isArray(entry?.content?.items) || isPinnedTimelineEntry(entry)) return '';
        const roots = new Set();
        for (const content of getTimelineEntryItemContents(entry)) {
            const tweet = getTimelineItemTweet(content);
            if (getTimelineTweetUsername(tweet) !== profileUsername) continue;
            const target = getTimelineTweetTarget(tweet, profileUsername);
            if (target && target !== profileUsername) continue;
            const id = String(tweet?.rest_id || tweet?.legacy?.id_str || '');
            const root = String(tweet?.legacy?.conversation_id_str || '');
            if (!tweet?.legacy?.in_reply_to_status_id_str && id !== root) continue;
            if (id && root) roots.add(root);
        }
        return roots.size === 1 ? [...roots][0] : '';
    }

    function reconcileOwnConversationEntries(instructions, profileUsername) {
        if (!profileUsername || !/^\/[A-Za-z0-9_]{1,15}\/all\/?$/.test(location.pathname) ||
            !isEnabled(userSettings.hideOtherMentionsInAll)) return false;
        let cache = ownLongConversationEntriesByProfile.get(profileUsername);
        if (!cache) {
            cache = new Map();
        }
        const groups = new Map();
        for (const instruction of instructions) {
            for (const entry of instruction?.entries || []) {
                const key = getOwnConversationKey(entry, profileUsername);
                if (!key) continue;
                if (!groups.has(key)) groups.set(key, []);
                groups.get(key).push(entry);
            }
        }
        let changed = false;
        const replacements = new Map();
        const compareIds = (a, b) => a.length - b.length || a.localeCompare(b);
        for (const [rootId, entries] of groups) {
            const stableId = 'profile-conversation-' + rootId;
            const previous = cache.get(stableId);
            const variants = previous ? [...entries, previous] : entries;
            const ownItems = new Map();
            const otherItems = new Map();
            for (const variant of variants) {
                for (const item of variant.content.items) {
                    const tweet = getTimelineItemTweet(item?.item?.itemContent);
                    const id = String(tweet?.rest_id || tweet?.legacy?.id_str || '');
                    if (!id) continue;
                    const target = getTimelineTweetTarget(tweet, profileUsername);
                    const isOwn = getTimelineTweetUsername(tweet) === profileUsername &&
                        String(tweet?.legacy?.conversation_id_str || '') === rootId &&
                        (!target || target === profileUsername);
                    (isOwn ? ownItems : otherItems).set(id, item);
                }
            }
            const rootItem = ownItems.get(rootId);
            if (!rootItem) continue;

            const original = entries.find(entry => hasOwnOriginalRoot(entry,profileUsername));
            const branch = original && getTimelineEntryItemContents(original).map(getTimelineItemTweet).find(tweet =>
                tweet?.legacy?.in_reply_to_screen_name &&
                tweet.legacy.in_reply_to_screen_name.toLowerCase() !== profileUsername);
            const continuation = branch && entries.find(entry => {
                if (entry === original) return false;
                const chain = entry.content?.metadata?.conversationMetadata?.allTweetIds;
                const posts = getTimelineEntryItemContents(entry).map(getTimelineItemTweet);
                return Array.isArray(chain) && String(chain[0]) === rootId && posts.length > 0 &&
                    chain.length === posts.length + 1 && posts.every((tweet,index) =>
                        getTimelineTweetUsername(tweet) === profileUsername &&
                        String(tweet.legacy?.in_reply_to_status_id_str || '') === String(chain[index]) &&
                        String(tweet.rest_id || tweet.legacy?.id_str || '') === String(chain[index+1]));
            });
            if (continuation) {
                const viewer = getAuthenticatedUsername().toLowerCase();
                const target = branch.legacy.in_reply_to_screen_name.toLowerCase();
                if (viewer && !isEnabled(userSettings.hideFollowedMentionsInAll)) loadFollowingCache(viewer);
                if (viewer && target !== viewer && (isEnabled(userSettings.hideFollowedMentionsInAll) ||
                    followingByUsername.get(target) === false)) {
                    const canonical = JSON.parse(JSON.stringify(original));
                    canonical.entryId = stableId;
                    canonical.content.items = [rootItem,...continuation.content.items].map(item => {
                        const copy = JSON.parse(JSON.stringify(item));
                        const tweet = getTimelineItemTweet(copy.item.itemContent);
                        copy.entryId = stableId + '-tweet-' + (tweet.rest_id || tweet.legacy.id_str);
                        return copy;
                    });
                    canonical.content.metadata.conversationMetadata.allTweetIds =
                        [...continuation.content.metadata.conversationMetadata.allTweetIds];
                    getMarkedAllRootTweetIds(profileUsername,viewer).add(rootId);
                    const hidden = getHiddenAllTweetIds(profileUsername,viewer);
                    for (const id of canonical.content.metadata.conversationMetadata.allTweetIds) hidden.delete(String(id));
                    replacements.set(rootId,canonical);
                    cache.set(stableId,JSON.parse(JSON.stringify(canonical)));
                    ownLongConversationEntriesByProfile.set(profileUsername,cache);
                    changed = true;
                    continue;
                }
            }
            const replyIds = [...ownItems.keys()].filter(id => id !== rootId).sort(compareIds);
            const selectedIds = [rootId, ...replyIds.slice(-2)];
            let template = entries[0];
            let newest = '';
            for (const variant of variants) {
                const ids = getTimelineEntryTweetIds(variant).filter(id => ownItems.has(id)).sort(compareIds);
                const last = ids.at(-1) || '';
                if (compareIds(last, newest) > 0) { newest = last; template = variant; }
            }
            const canonical = JSON.parse(JSON.stringify(template));
            canonical.entryId = stableId;
            canonical.content.items = [
                ...selectedIds.map(id => ownItems.get(id)),
                ...otherItems.values()
            ].map(item => {
                const copy = JSON.parse(JSON.stringify(item));
                const tweet = getTimelineItemTweet(copy?.item?.itemContent);
                const id = String(tweet?.rest_id || tweet?.legacy?.id_str || '');
                copy.entryId = stableId + '-tweet-' + id;
                return copy;
            });
            const metadata = canonical.content.metadata ||= {};
            const conversation = metadata.conversationMetadata ||= {};
            const knownIds = new Set([rootId]);
            for (const variant of variants) {
                for (const id of variant.content.metadata?.conversationMetadata?.allTweetIds || []) {
                    knownIds.add(String(id));
                }
            }
            for (const id of [...ownItems.keys(), ...otherItems.keys()]) knownIds.add(id);
            conversation.allTweetIds = [rootId, ...[...knownIds].filter(id => id !== rootId).sort(compareIds)];
            replacements.set(rootId, canonical);
            if (replyIds.length >= 2 || previous) {
                cache.set(stableId, JSON.parse(JSON.stringify(canonical)));
                ownLongConversationEntriesByProfile.set(profileUsername, cache);
            }
            if (entries.length !== 1 || JSON.stringify(entries[0]) !== JSON.stringify(canonical)) changed = true;

        }
        const emitted = new Set();
        for (const instruction of instructions) {
            if (!Array.isArray(instruction?.entries)) continue;
            instruction.entries = instruction.entries.flatMap(entry => {
                const key = getOwnConversationKey(entry, profileUsername);
                if (!replacements.has(key)) return [entry];
                if (emitted.has(key)) return [];
                emitted.add(key);
                return [replacements.get(key)];
            });
        }
        return changed;
    }

    function getShortThreadEntries(json) {
        return getProfileTimelineInstructions(json).flatMap(instruction => [
            ...(instruction?.entry ? [instruction.entry] : []),
            ...(Array.isArray(instruction?.entries) ? instruction.entries : [])
        ]);
    }

    function getShortThreadRoot(entry, profileUsername) {
        if (!hasOwnOriginalRoot(entry, profileUsername)) return '';
        const ids = entry?.content?.metadata?.conversationMetadata?.allTweetIds;
        if (!Array.isArray(entry?.content?.items)) return '';
        const rootId = String(ids[0] || '');
        const hasOwnPrefix = getTimelineEntryItemContents(entry).some(content => {
            const tweet = getTimelineItemTweet(content);
            return String(tweet?.rest_id || tweet?.legacy?.id_str || '') !== rootId &&
                getTimelineTweetUsername(tweet) === profileUsername &&
                getTimelineTweetTarget(tweet, profileUsername) === profileUsername;
        });
        return hasOwnPrefix ? '' : rootId;
    }

    function shouldRepairShortOwnThreads(requestUrl) {
        return isRepliesProfileTimelineRequest(requestUrl) &&
            /^\/[A-Za-z0-9_]{1,15}\/all\/?$/.test(location.pathname) &&
            isEnabled(userSettings.hideOtherMentionsInAll);
    }

    async function fetchShortOwnThreadDetails(json, requestUrl, requestInit) {
        const match = location.pathname.match(/^\/([A-Za-z0-9_]{1,15})\/all\/?$/);
        if (!match || typeof RepostFetch !== 'function') return [];
        const profileUsername = match[1].toLowerCase();
        const roots = [...new Set(getShortThreadEntries(json).filter(entry => {
            const rootId = getShortThreadRoot(entry, profileUsername);
            if (!rootId) return false;
            const contents = getTimelineEntryItemContents(entry);
            const ids = new Set(getTimelineEntryTweetIds(entry));
            return contents.some(content => {
                const parent = String(getTimelineItemTweet(content)?.legacy
                    ?.in_reply_to_status_id_str || '');
                return parent && !ids.has(parent);
            });
        }).map(entry => getShortThreadRoot(entry, profileUsername)))].slice(0, 4);

        const results = await Promise.all(roots.map(async rootId => {
            try {
                const url = buildTweetDetailUrl(requestUrl, rootId);
                if (!url) return null;
                const response = await RepostFetch.call(pageWindow, url, requestInit);
                if (!response?.ok) {

                    return null;
                }
                return { rootId, profileUsername, json: await response.json() };
            }
            catch (error) {

                return null;
            }
        }));
        return results.filter(Boolean);
    }

    async function previewShortOwnThreadDetails(requestUrl, requestInit) {
        try {
            const response = await RepostFetch.call(pageWindow, requestUrl, requestInit);
            if (!response?.ok) {

                return [];
            }
            return await fetchShortOwnThreadDetails(await response.json(), requestUrl, requestInit);
        }
        catch (error) {

            return [];
        }
    }

    function getSingleSafeOwnReply(detailJson, rootId, profileUsername) {
        const instructions = detailJson?.data
            ?.threaded_conversation_with_injections_v2?.instructions;
        if (!Array.isArray(instructions)) return null;
        const candidates = new Map();
        for (const instruction of instructions) {
            const entries = [
                ...(instruction?.entry ? [instruction.entry] : []),
                ...(Array.isArray(instruction?.entries) ? instruction.entries : [])
            ];
            for (const entry of entries) {
                const items = Array.isArray(entry?.content?.items)
                    ? entry.content.items
                    : entry?.content?.itemContent
                        ? [{ entryId: entry.entryId, item: { itemContent: entry.content.itemContent } }]
                        : [];
                for (const item of items) {
                    const tweet = getTimelineItemTweet(item?.item?.itemContent);
                    const id = String(tweet?.rest_id || tweet?.legacy?.id_str || '');
                    if (!id || id === rootId || getTimelineTweetUsername(tweet) !== profileUsername) continue;
                    const target = getTimelineTweetTarget(tweet, profileUsername);
                    if (target && target !== profileUsername) continue;
                    if (String(tweet?.legacy?.conversation_id_str || '') !== rootId) continue;
                    candidates.set(id, {
                        id, item,
                        parentId: String(tweet?.legacy?.in_reply_to_status_id_str || '')
                    });
                }
            }
        }
        const reachable = new Set([rootId]);
        let changed = true;
        while (changed) {
            changed = false;
            for (const candidate of candidates.values()) {
                if (!reachable.has(candidate.id) && reachable.has(candidate.parentId)) {
                    reachable.add(candidate.id);
                    changed = true;
                }
            }
        }
        const safeReplies = [...candidates.values()].filter(candidate => reachable.has(candidate.id));

        return safeReplies.length === 1 ? safeReplies[0] : null;
    }

    function mergeShortOwnThreadDetails(json, details, profileUsername) {
        if (!Array.isArray(details) || !details.length) return false;
        const entries = getShortThreadEntries(json);
        const presentIds = new Set(entries.flatMap(getTimelineEntryTweetIds));
        const repairedRoots = new Set();
        let changed = false;
        for (const detail of details) {
            if (detail.profileUsername !== profileUsername || repairedRoots.has(detail.rootId)) continue;
            const targets = entries.filter(entry => getShortThreadRoot(entry, profileUsername) === detail.rootId);
            if (targets.length !== 1) continue;
            const entry = targets[0];
            const reply = getSingleSafeOwnReply(detail.json, detail.rootId, profileUsername);
            if (!reply || presentIds.has(reply.id)) continue;
            const items = entry.content.items;
            const rootIndex = items.findIndex(item => {
                const tweet = getTimelineItemTweet(item?.item?.itemContent);
                return String(tweet?.rest_id || tweet?.legacy?.id_str || '') === detail.rootId;
            });
            if (rootIndex < 0) continue;
            const item = JSON.parse(JSON.stringify(reply.item));
            item.entryId = entry.entryId + '-tweet-' + reply.id;
            items.splice(rootIndex + 1, 0, item);
            const ids = entry.content.metadata.conversationMetadata.allTweetIds;
            if (!ids.some(id => String(id) === reply.id)) ids.splice(1, 0, reply.id);
            presentIds.add(reply.id);
            repairedRoots.add(detail.rootId);
            changed = true;

        }
        return changed;
    }

    function isStandaloneProfileMentionEntry(
        entry,
        profileUsername
    ) {
        const itemContents =
            getTimelineEntryItemContents(entry);

        if (itemContents.length !== 1) {
            return false;
        }

        const tweet = getTimelineItemTweet(itemContents[0]);
        const legacy = tweet?.legacy;
        const tweetId = String(
            tweet?.rest_id || legacy?.id_str || ''
        );
        const conversationId = String(
            legacy?.conversation_id_str || ''
        );
        const targetUsername = String(
            legacy?.in_reply_to_screen_name || ''
        ).toLowerCase();
        const text = String(legacy?.full_text || '')
            .trimStart();

        return Boolean(
            tweetId &&
            !deletedNativeMentionIds.has(tweetId) &&
            conversationId === tweetId &&
            !legacy?.in_reply_to_status_id_str &&
            Number(legacy?.reply_count || 0) === 0 &&
            targetUsername &&
            targetUsername !== profileUsername &&
            getTimelineTweetUsername(tweet) === profileUsername &&
            text.toLowerCase().startsWith(
                '@' + targetUsername
            )
        );
    }

    function mergeStandaloneMentionsIntoReplies(
        repliesJson,
        originalsJson
    ) {
        const match = location.pathname.match(
            /^\/([A-Za-z0-9_]{1,15})\/(?:all|with_replies)\/?$/
        );
        if (!match) {

            return false;
        }

        const profileUsername = match[1].toLowerCase();
        const repliesInstructions =
            getProfileTimelineInstructions(repliesJson);
        const originalsInstructions =
            getProfileTimelineInstructions(originalsJson);



        if (
            !repliesInstructions.length ||
            !originalsInstructions.length
        ) {

            return false;
        }

        const repliesAddEntries =
            repliesInstructions.find(
                instruction =>
                    Array.isArray(instruction?.entries) &&
                    instruction.type === 'TimelineAddEntries'
            );

        if (!repliesAddEntries) {

            return false;
        }

        const replyItemTemplate =
            repliesAddEntries.entries.find(
                entry =>
                    entry?.content?.entryType ===
                        'TimelineTimelineItem' &&
                    entry?.content?.itemContent?.itemType ===
                        'TimelineTweet'
            );

        const existingIds = new Set();
        const repliedConversationRootIds = new Set();
        for (const instruction of repliesInstructions) {
            const entries = [];
            if (instruction?.entry) entries.push(instruction.entry);
            if (Array.isArray(instruction?.entries)) {
                entries.push(...instruction.entries);
            }
            for (const entry of entries) {
                const conversationIds =
                    entry?.content
                        ?.metadata
                        ?.conversationMetadata
                        ?.allTweetIds;

                if (
                    entry?.content?.displayType ===
                        'VerticalConversation' &&
                    Array.isArray(conversationIds) &&
                    conversationIds.length > 1
                ) {
                    repliedConversationRootIds.add(
                        String(conversationIds[0] || '')
                    );
                }

                for (const id of getTimelineEntryTweetIds(entry)) {
                    existingIds.add(id);
                }
            }
        }

        const standaloneEntries = [];
        for (const instruction of originalsInstructions) {
            if (!Array.isArray(instruction?.entries)) continue;
            for (const entry of instruction.entries) {
                if (!isStandaloneProfileMentionEntry(
                    entry,
                    profileUsername
                )) {
                    continue;
                }

                const ids = getTimelineEntryTweetIds(entry);
                if (
                    !ids.length ||
                    ids.some(id =>
                        existingIds.has(id) ||
                        repliedConversationRootIds.has(id)
                    )
                ) {
                    continue;
                }

                let clonedEntry;
                try {
                    clonedEntry = JSON.parse(JSON.stringify(entry));
                }
                catch (e) {
                    clonedEntry = entry;
                }

                clonedEntry.entryId =
                    'standalone-mention-' + ids[0];

                if (
                    replyItemTemplate?.content?.clientEventInfo &&
                    clonedEntry?.content
                ) {
                    try {
                        clonedEntry.content.clientEventInfo =
                            JSON.parse(JSON.stringify(
                                replyItemTemplate
                                    .content
                                    .clientEventInfo
                            ));
                    }
                    catch (e) {}
                }

                standaloneEntries.push(clonedEntry);
                for (const id of ids) existingIds.add(id);
            }
        }



        if (!standaloneEntries.length) return false;

        standaloneEntries.sort(
            (a, b) =>
                getTimelineEntryNewestTime(b) -
                getTimelineEntryNewestTime(a)
        );

        const targetEntries = repliesAddEntries.entries;



        for (const standaloneEntry of standaloneEntries) {
            const standaloneTime =
                getTimelineEntryNewestTime(standaloneEntry);
            let insertIndex = targetEntries.findIndex(entry => {
                const cursorType = entry?.content?.cursorType;
                if (
                    cursorType ||
                    isPinnedTimelineEntry(entry)
                ) {
                    return false;
                }
                const entryTime = getTimelineEntryNewestTime(entry);
                return Boolean(
                    standaloneTime &&
                    entryTime &&
                    entryTime < standaloneTime
                );
            });

            if (insertIndex < 0) {
                insertIndex = targetEntries.findIndex(
                    entry =>
                        entry?.content?.cursorType === 'Bottom'
                );
            }

            if (insertIndex < 0) {
                insertIndex = targetEntries.length;
            }

            let previousSortIndex = null;

            for (let i = insertIndex - 1; i >= 0; i--) {
                const value = String(
                    targetEntries[i]?.sortIndex || ''
                );
                if (/^\d+$/.test(value)) {
                    previousSortIndex = BigInt(value);
                    break;
                }
            }

            if (previousSortIndex !== null) {
                let allocatedSortIndex =
                    previousSortIndex - 1n;

                standaloneEntry.sortIndex =
                    allocatedSortIndex.toString();

                for (
                    let i = insertIndex;
                    i < targetEntries.length;
                    i++
                ) {
                    const entry = targetEntries[i];
                    if (entry?.content?.cursorType) break;

                    const value = String(entry?.sortIndex || '');
                    if (!/^\d+$/.test(value)) continue;

                    const currentSortIndex = BigInt(value);
                    if (currentSortIndex < allocatedSortIndex) {
                        break;
                    }

                    allocatedSortIndex -= 1n;
                    entry.sortIndex =
                        allocatedSortIndex.toString();
                }
            }

            targetEntries.splice(
                insertIndex,
                0,
                standaloneEntry
            );
        }





        for (const entry of standaloneEntries) {
            for (const id of getTimelineEntryTweetIds(entry)) {
                standaloneMentionIds.add(id);
                standaloneMentionProfiles.set(
                    id,
                    profileUsername
                );
            }
        }

        return true;
    }

    function rememberTimelineEntryTweetIds(
        entry,
        rememberedTweetIds
    ) {
        for (const itemContent of
            getTimelineEntryItemContents(entry)) {
            const tweet =
                getTimelineItemTweet(itemContent);

            const tweetId =
                tweet?.rest_id ||
                tweet?.legacy?.id_str;

            if (tweetId) {
                rememberedTweetIds.add(
                    String(tweetId)
                );
            }
        }
    }

    function rememberPinnedEntryTweetIds(
        entry,
        rememberedTweetIds
    ) {
        const itemContents = getTimelineEntryItemContents(entry);
        const pinnedContents = itemContents.filter(
            itemContent =>
                itemContent?.socialContext?.contextType === 'Pin'
        );

        const contents = pinnedContents.length
            ? pinnedContents
            : itemContents;

        for (const itemContent of contents) {
            const tweet = getTimelineItemTweet(itemContent);
            const tweetId =
                tweet?.rest_id ||
                tweet?.legacy?.id_str;
            if (tweetId) rememberedTweetIds.add(String(tweetId));
        }
    }

    function collectProfilePinnedTweetIds(
        instructions,
        profileUsername,
        pinnedTweetIds
    ) {
        if (!profileUsername) return;

        for (const instruction of instructions) {
            const entries = [];
            if (instruction?.entry) entries.push(instruction.entry);
            if (Array.isArray(instruction?.entries)) {
                entries.push(...instruction.entries);
            }

            for (const entry of entries) {
                for (const itemContent of
                    getTimelineEntryItemContents(entry)) {
                    const tweet = getTimelineItemTweet(itemContent);
                    const user = tweet
                        ?.core
                        ?.user_results
                        ?.result;
                    const username = String(
                        user?.legacy?.screen_name ||
                        user?.core?.screen_name ||
                        ''
                    ).toLowerCase();

                    if (username !== profileUsername) continue;

                    const ids = user
                        ?.pinned_items
                        ?.tweet_ids_str;

                    if (!Array.isArray(ids)) continue;
                    for (const id of ids) {
                        if (id) pinnedTweetIds.add(String(id));
                    }
                }
            }
        }
    }

    function injectKnownPinnedInstructions(
        instructions,
        pinnedTweetIds
    ) {
        if (!pinnedTweetIds.size) return false;

        const alreadyPinned = collectPinnedTimelineEntries(instructions);
        const existingIds = new Set();
        for (const entry of alreadyPinned) {
            for (const itemContent of getTimelineEntryItemContents(entry)) {
                const tweet = getTimelineItemTweet(itemContent);
                const id = String(
                    tweet?.rest_id || tweet?.legacy?.id_str || ''
                );
                if (id) existingIds.add(id);
            }
        }

        const syntheticInstructions = [];

        for (const pinnedId of pinnedTweetIds) {
            if (existingIds.has(pinnedId)) continue;

            let sourceContent = null;
            let sourceSortIndex = null;

            for (const instruction of instructions) {
                const entries = [];
                if (instruction?.entry) entries.push(instruction.entry);
                if (Array.isArray(instruction?.entries)) {
                    entries.push(...instruction.entries);
                }

                for (const entry of entries) {
                    const matchingContent =
                        getTimelineEntryItemContents(entry)
                            .find(itemContent => {
                                const tweet =
                                    getTimelineItemTweet(itemContent);
                                const id = String(
                                    tweet?.rest_id ||
                                    tweet?.legacy?.id_str ||
                                    ''
                                );
                                return id === pinnedId;
                            });

                    if (!matchingContent) continue;
                    sourceContent = matchingContent;
                    sourceSortIndex = entry?.sortIndex || null;
                    break;
                }
                if (sourceContent) break;
            }

            if (!sourceContent) continue;

            let itemContent;
            try {
                itemContent = JSON.parse(JSON.stringify(sourceContent));
            }
            catch (e) {
                itemContent = sourceContent;
            }

            itemContent.socialContext = {
                contextType: 'Pin',
                text: '固定',
                type: 'TimelineGeneralContext'
            };

            const syntheticInstruction = {
                entry: {
                    content: {
                        __typename: 'TimelineTimelineItem',
                        clientEventInfo: {
                            component: 'pinned_tweets',
                            element: 'tweet'
                        },
                        entryType: 'TimelineTimelineItem',
                        itemContent
                    },
                    entryId: `tweet-${pinnedId}`,
                    sortIndex: sourceSortIndex || pinnedId
                },
                type: 'TimelinePinEntry'
            };

            Object.defineProperty(
                syntheticInstruction,
                '__xDefaultAllSyntheticPin',
                { value: true }
            );
            syntheticInstructions.push(syntheticInstruction);
        }

        if (!syntheticInstructions.length) return false;

        let insertIndex = 0;
        for (let index = 0; index < instructions.length; index++) {
            if (instructions[index]?.type === 'TimelineClearCache') {
                insertIndex = index + 1;
            }
        }
        instructions.splice(insertIndex, 0, ...syntheticInstructions);
        return true;
    }


    function rememberOwnLongConversationEntries(instructions, profileUsername) {
        return reconcileOwnConversationEntries(instructions, profileUsername);
    }

    function mergeRememberedOwnLongConversations(instructions, profileUsername) {
        return reconcileOwnConversationEntries(instructions, profileUsername);
    }

    function isPinnedTimelineEntry(entry) {
        const content = entry?.content;
        if (!content) return false;
        if (
            content.clientEventInfo?.component === 'pinned_tweets'
        ) {
            return true;
        }
        return getTimelineEntryItemContents(entry).some(itemContent =>
            itemContent?.socialContext?.contextType === 'Pin'
        );
    }

    function collectPinnedTimelineEntries(instructions) {
        const pinnedEntries = [];

        for (const instruction of instructions) {
            const entries = [];
            if (instruction?.entry) entries.push(instruction.entry);
            if (Array.isArray(instruction?.entries)) {
                entries.push(...instruction.entries);
            }
            for (const entry of entries) {
                if (!isPinnedTimelineEntry(entry)) continue;
                pinnedEntries.push(entry);
            }
        }

        return pinnedEntries;
    }

    function rememberPinnedTimelineEntries(
        instructions,
        pinnedTweetIds,
        profileUsername,
        requestUserId
    ) {
        const pinnedEntries =
            collectPinnedTimelineEntries(instructions);

        if (!pinnedEntries.length) return;

        pinnedTweetIds.clear();

        for (const entry of pinnedEntries) {
            rememberPinnedEntryTweetIds(entry, pinnedTweetIds);
        }

        if (!profileUsername && !requestUserId) return;

        const cloneEntries = () => pinnedEntries.map(entry => {
            try {
                return JSON.parse(JSON.stringify(entry));
            }
            catch (e) {
                return entry;
            }
        });

        if (profileUsername) {
            pinnedAllEntriesByProfile.set(
                String(profileUsername).toLowerCase(),
                cloneEntries()
            );
        }

        if (requestUserId) {
            pinnedAllEntriesByUserId.set(
                String(requestUserId),
                cloneEntries()
            );
        }
    }

    function getPinnedTimelineProfileUsername(instructions) {
        for (const instruction of instructions) {
            const entries = [];
            if (instruction?.entry) entries.push(instruction.entry);
            if (Array.isArray(instruction?.entries)) {
                entries.push(...instruction.entries);
            }

            for (const entry of entries) {
                if (!isPinnedTimelineEntry(entry)) continue;

                for (const itemContent of
                    getTimelineEntryItemContents(entry)) {
                    const username =
                        getTimelineTweetUsername(
                            getTimelineItemTweet(itemContent)
                        );

                    if (username) return username;
                }
            }
        }

        return '';
    }

    function mergePinnedEntriesIntoAllTimeline(
        instructions,
        rememberedPinnedEntries = []
    ) {
        const pinnedEntries = [];
        const pinnedInstructions = [];
        const nativePinnedEntryIndexes = new Map();

        for (let index = 0; index < instructions.length; index++) {
            const instruction = instructions[index];
            if (instruction?.__xDefaultAllSyntheticPin) {
                continue;
            }
            if (
                instruction?.entry &&
                isPinnedTimelineEntry(instruction.entry)
            ) {
                pinnedEntries.push(instruction.entry);
                pinnedInstructions.push(index);
                nativePinnedEntryIndexes.set(
                    instruction.entry,
                    index
                );
            }
        }

        pinnedEntries.push(...rememberedPinnedEntries);

        if (!pinnedEntries.length) return false;

        const targetInstruction = instructions.find(instruction =>
            Array.isArray(instruction?.entries)
        );
        if (!targetInstruction) return false;

        const existingEntryIds = new Set(
            targetInstruction.entries
                .map(entry => String(entry?.entryId || ''))
                .filter(Boolean)
        );
        const existingTweetIds = new Set();
        for (const entry of targetInstruction.entries) {
            rememberTimelineEntryTweetIds(entry, existingTweetIds);
        }

        const additions = [];
        const preservedPinnedInstructions = new Set();
        for (const entry of pinnedEntries) {
            const tweetIds = new Set();
            rememberTimelineEntryTweetIds(entry, tweetIds);
            const entryId = String(entry?.entryId || '');
            const alreadyPresent =
                (entryId && existingEntryIds.has(entryId)) ||
                Array.from(tweetIds).some(tweetId =>
                    existingTweetIds.has(tweetId)
                );
            if (alreadyPresent) {
                const nativeIndex =
                    nativePinnedEntryIndexes.get(entry);
                if (nativeIndex !== undefined) {
                    // X can return the pinned tweet both as a native
                    // TimelinePinEntry and again inside a conversation
                    // module. Keep the native pin command; removing it
                    // makes the tweet remain only in its lower-ranked spot.
                    preservedPinnedInstructions.add(nativeIndex);
                }
                continue;
            }
            additions.push(entry);
            if (entryId) existingEntryIds.add(entryId);
            for (const tweetId of tweetIds) {
                existingTweetIds.add(tweetId);
            }
        }

        if (additions.length) {
            targetInstruction.entries.unshift(...additions);
        }

        let removedPinnedInstructionCount = 0;
        for (let index = pinnedInstructions.length - 1; index >= 0; index--) {
            const instructionIndex = pinnedInstructions[index];
            if (preservedPinnedInstructions.has(instructionIndex)) {
                continue;
            }
            instructions.splice(instructionIndex, 1);
            removedPinnedInstructionCount++;
        }

        return (
            additions.length > 0 ||
            removedPinnedInstructionCount > 0
        );
    }

    function shouldRemoveAllTimelineEntry(
        entry,
        profileUsername,
        authenticatedUsername
    ) {
        const itemContents =
            getTimelineEntryItemContents(entry);

        for (
            let index = itemContents.length - 1;
            index >= 0;
            index--
        ) {
            const tweet =
                getTimelineItemTweet(
                    itemContents[index]
                );

            if (
                !tweet ||
                getTimelineTweetUsername(tweet) !==
                    profileUsername
            ) {
                continue;
            }

            const targetUsername =
                getTimelineTweetTarget(
                    tweet,
                    profileUsername,
                    authenticatedUsername
                );

            if (!targetUsername) {
                return false;
            }

            if (
                !isEnabled(
                    userSettings.hideFollowedMentionsInAll
                )
            ) {
                loadFollowingCache(
                    authenticatedUsername
                );

                if (
                    followingByUsername.get(
                        targetUsername
                    ) === true
                ) {
                    return false;
                }

                if (
                    !followingByUsername.has(
                        targetUsername
                    )
                ) {
                    return false;
                }
            }

            return (
                targetUsername !== profileUsername &&
                targetUsername !== authenticatedUsername
            );
        }

        return false;
    }

    function hasOwnOriginalRoot(
        entry,
        profileUsername
    ) {
        const allTweetIds =
            entry?.content
                ?.metadata
                ?.conversationMetadata
                ?.allTweetIds;

        if (!Array.isArray(allTweetIds) || !allTweetIds.length) {
            return false;
        }

        const rootTweetId = String(allTweetIds[0] || '');

        return getTimelineEntryItemContents(entry)
            .some(itemContent => {
                const tweet =
                    getTimelineItemTweet(itemContent);

                const tweetId = String(
                    tweet?.rest_id ||
                    tweet?.legacy?.id_str ||
                    ''
                );

                return (
                    tweetId === rootTweetId &&
                    !tweet?.legacy
                        ?.in_reply_to_status_id_str &&
                    getTimelineTweetUsername(tweet) ===
                        profileUsername
                );
            });
    }

    function filterAllTimelineJson(json, requestUrl = '', shortThreadDetails = []) {
        const match =
            location.pathname.match(
                /^\/([A-Za-z0-9_]{1,15})\/all\/?$/
            );

        const instructions =
            json
                ?.data
                ?.user
                ?.result
                ?.timeline
                ?.timeline
                ?.instructions ||
            json
                ?.data
                ?.user_result_by_screen_name
                ?.result
                ?.profile_with_replies_timeline_v2
                ?.timeline
                ?.instructions;

        if (!Array.isArray(instructions)) {
            return false;
        }

        let changed = false;

        const requestContext =
            getAllTimelineRequestContext(requestUrl);

        const responseProfileUsername =
            getPinnedTimelineProfileUsername(instructions);

        const profileUsername = match
            ? match[1].toLowerCase()
            : responseProfileUsername;

        if (!requestContext.hasCursor) {
            if (
                rememberOwnLongConversationEntries(
                    instructions,
                    profileUsername
                )
            ) {
                changed = true;
            }
        }
        else if (
            mergeRememberedOwnLongConversations(
                instructions,
                profileUsername
            )
        ) {
            changed = true;
        }

        if (match && isEnabled(userSettings.hideOtherMentionsInAll) &&
            mergeShortOwnThreadDetails(json, shortThreadDetails, profileUsername)) {
            changed = true;
        }

        const pinnedTweetIds = profileUsername
            ? getPinnedAllTweetIds(profileUsername)
            : new Set();

        collectProfilePinnedTweetIds(
            instructions,
            profileUsername,
            pinnedTweetIds
        );

        if (
            injectKnownPinnedInstructions(
                instructions,
                pinnedTweetIds
            )
        ) {
            changed = true;
        }

        rememberPinnedTimelineEntries(
            instructions,
            pinnedTweetIds,
            profileUsername,
            requestContext.userId
        );

        const rememberedPinnedEntries = [
            ...(profileUsername
                ? getPinnedAllEntries(profileUsername)
                : []),
            ...(requestContext.userId
                ? pinnedAllEntriesByUserId.get(
                    requestContext.userId
                ) || []
                : [])
        ];

        if (
            !requestContext.hasCursor &&
            mergePinnedEntriesIntoAllTimeline(
                instructions,
                rememberedPinnedEntries
            )
        ) {
            changed = true;
        }

        // UserTweetsAndReplies can arrive before the initial route changes
        // to /username/all. Preserve pinned entries during that transition,
        // but only apply the reply filter on the actual All route.
        if (!match) {
            return changed;
        }

        if (!isEnabled(userSettings.hideOtherMentionsInAll)) {
            return changed;
        }

        const authenticatedUsername =
            getAuthenticatedUsername()
                .toLowerCase();

        if (!authenticatedUsername) {
            return changed;
        }

        const rememberedTweetIds =
            getHiddenAllTweetIds(
                profileUsername,
                authenticatedUsername
            );

        for (const tweetId of pinnedTweetIds) {
            rememberedTweetIds.delete(tweetId);
        }

        for (const instruction of instructions) {
            if (!Array.isArray(instruction?.entries)) {
                continue;
            }

            const entries = instruction.entries;

            const filteredEntries = entries.filter(entry => {
                if (isPinnedTimelineEntry(entry)) {
                    rememberPinnedEntryTweetIds(
                        entry,
                        pinnedTweetIds
                    );
                    return true;
                }

                const remove =
                    shouldRemoveAllTimelineEntry(
                        entry,
                        profileUsername,
                        authenticatedUsername
                    );

                if (!remove) return true;

                // Keep a module whose original root belongs to the profile
                // owner. Its individual reply cells are hidden by the DOM
                // filter without sacrificing the owner's original post.
                const keepOwnOriginalRoot = hasOwnOriginalRoot(
                    entry,
                    profileUsername
                );

                if (keepOwnOriginalRoot) {
                    // Keep the whole conversation module so the DOM filter
                    // can hide only the external-mention branch. Remembering
                    // every ID here used to hide the owner's safe self-reply
                    // prefix as well (A -> own B -> other C -> own D).
                    const moduleTweetIds = new Set();
                    rememberTimelineEntryTweetIds(
                        entry,
                        moduleTweetIds
                    );



                    for (const tweetId of moduleTweetIds) {
                        rememberedTweetIds.delete(tweetId);
                    }

                    const rootTweetId = String(
                        entry?.content
                            ?.metadata
                            ?.conversationMetadata
                            ?.allTweetIds?.[0] ||
                        ''
                    );

                    if (rootTweetId) {
                        rememberedTweetIds.delete(rootTweetId);
                        getMarkedAllRootTweetIds(
                            profileUsername,
                            authenticatedUsername
                        ).add(rootTweetId);
                    }
                }
                else {
                    rememberTimelineEntryTweetIds(
                        entry,
                        rememberedTweetIds
                    );
                }

                return keepOwnOriginalRoot;
            });

            if (filteredEntries.length !== entries.length) {
                instruction.entries = filteredEntries;
                changed = true;
            }
        }

        return changed;
    }

    function filterAllTimelineResponse(
        xhr,
        value,
        property
    ) {
        if (
            !isAllProfileTimelineRequest(xhr.__rtUrl || '')
        ) {
            return value;
        }




        if (typeof value === 'string') {
            const cacheKey =
                property === 'responseText'
                    ? '__allFilteredResponseText'
                    : '__allFilteredResponse';

            if (
                Object.prototype.hasOwnProperty.call(
                    xhr,
                    cacheKey
                )
            ) {
                return xhr[cacheKey];
            }

            try {
                const json = JSON.parse(value);
                let changed = filterAllTimelineJson(
                    json,
                    xhr.__rtUrl,
                    xhr.__shortOwnThreadDetails
                );

                if (
                    xhr.__standaloneMentionOriginalsJson &&
                    mergeStandaloneMentionsIntoReplies(
                        json,
                        xhr.__standaloneMentionOriginalsJson
                    )
                ) {
                    changed = true;

                }

                xhr[cacheKey] = changed
                    ? JSON.stringify(json)
                    : value;

                return xhr[cacheKey];
            }
            catch (e) {
                return value;
            }
        }

        if (value && typeof value === 'object') {
            filterAllTimelineJson(
                value,
                xhr.__rtUrl,
                xhr.__shortOwnThreadDetails
            );
            if (xhr.__standaloneMentionOriginalsJson) {
                const merged = mergeStandaloneMentionsIntoReplies(
                    value,
                    xhr.__standaloneMentionOriginalsJson
                );

            }
        }

        return value;
    }

    const RepostXHR =
        pageWindow.XMLHttpRequest;

    function installAllTimelineResponseFilter(
        property
    ) {
        try {
            const descriptor =
                Object.getOwnPropertyDescriptor(
                    RepostXHR.prototype,
                    property
                );

            if (
                !descriptor?.get ||
                descriptor.configurable === false
            ) {
                return false;
            }

            Object.defineProperty(
                RepostXHR.prototype,
                property,
                {
                    configurable:
                        descriptor.configurable,
                    enumerable:
                        descriptor.enumerable,
                    get: function () {
                        return filterAllTimelineResponse(
                            this,
                            descriptor.get.call(this),
                            property
                        );
                    },
                    set: descriptor.set
                }
            );

            return true;
        }
        catch (e) {
            return false;
        }
    }

    if (RepostXHR) {

        const responseFilterInstalled =
            installAllTimelineResponseFilter(
            'response'
        );

        const responseTextFilterInstalled =
            installAllTimelineResponseFilter(
            'responseText'
        );



        const originalRepostOpen =
            RepostXHR.prototype.open;

        const originalRepostAddEventListener =
            RepostXHR.prototype.addEventListener;

        RepostXHR.prototype.addEventListener =
            function (type, listener, options) {
                if (isRepliesProfileTimelineRequest(this.__rtUrl)) {

                }

                return originalRepostAddEventListener.call(
                    this,
                    type,
                    listener,
                    options
                );
            };

        RepostXHR.prototype.open =
            function (
                method,
                url,
                ...rest
            ) {
                this.__rtUrl =
                    url;
                this.__rtRequestHeaders = {};

                if (isRepliesProfileTimelineRequest(url)) {

                }

                if (String(url || '').includes('/TweetDetail?')) {

                }

                rememberOriginalsTimelineOperationId(
                    url
                );

                return originalRepostOpen.call(
                    this,
                    method,
                    url,
                    ...rest
                );
            };

        const originalRepostSetRequestHeader =
            RepostXHR.prototype.setRequestHeader;

        RepostXHR.prototype.setRequestHeader =
            function (name, value) {
                const key = String(name || '');

                if (key && this.__rtRequestHeaders) {
                    const oldValue =
                        this.__rtRequestHeaders[key];
                    this.__rtRequestHeaders[key] = oldValue
                        ? oldValue + ', ' + String(value)
                        : String(value);
                }

                return originalRepostSetRequestHeader.call(
                    this,
                    name,
                    value
                );
            };

        const originalRepostSend =
            RepostXHR.prototype.send;

        RepostXHR.prototype.send =
            function (...args) {
                const deletedId=getDeletedMentionRequestId(this.__rtUrl,args[0]);
                if (deletedId) this.addEventListener('load',()=>{
                    if (this.status<200 || this.status>=300) return;
                    try {
                        const json=this.responseType==='json' ? this.response : JSON.parse(this.responseText || '{}');
                        applySuccessfulMentionDeletion(deletedId,json);
                    }
                    catch (_) {}
                },{once:true});

                if (isRepliesProfileTimelineRequest(this.__rtUrl)) {

                }

                rememberStandaloneRequest(this.__rtUrl,this.__rtUrl,{
                    headers:this.__rtRequestHeaders,credentials:'include'
                });
                const originalsJsonPromise =
                    shouldAddStandaloneMentionsToReplies(
                        this.__rtUrl || ''
                    )
                        ? fetchOriginalsTimelineForReplies(
                            this.__rtUrl,
                            this.__rtUrl,
                            {
                                headers: this.__rtRequestHeaders,
                                credentials: 'include'
                            }
                        )
                        : null;

                const photoProfile = photoFeedProfile();
                if (shouldCaptureNativePhotoPage(this.__rtUrl)) {
                    this.addEventListener('load', () => {
                        try {
                            const json = this.responseType === 'json' ? this.response : JSON.parse(this.responseText);
                            acceptPhotoFeedPage(photoProfile,this.__rtUrl,{headers:this.__rtRequestHeaders,credentials:'same-origin'},json);
                        } catch (_) {}
                    },{once:true});
                }

                if (
                    typeof this.__rtUrl === 'string' &&
                    isProfileMetadataRequest(this.__rtUrl)
                ) {
                    this.addEventListener(
                        'load',
                        () => {
                            try {
                                const value =
                                    this.responseType === 'json'
                                        ? this.response
                                        : JSON.parse(
                                            this.responseText ||
                                            this.response ||
                                            '{}'
                                        );
                                rememberProfilePinnedMetadata(value);
                            }
                            catch (e) {}
                        }
                    );
                }

                if (
                    typeof this.__rtUrl ===
                        'string' &&
                    isTimelineRequest(
                        this.__rtUrl
                    )
                ) {
                    this.addEventListener(
                        'load',
                        () => {
                            try {
                                let json = null;

                                if (
                                    this.responseType ===
                                        'json' &&
                                    this.response
                                ) {
                                    json =
                                        this.response;
                                }
                                else if (
                                    typeof this.response ===
                                        'string' &&
                                    this.response
                                ) {
                                    json =
                                        JSON.parse(
                                            this.response
                                        );
                                }
                                else if (
                                    typeof this.responseText ===
                                        'string' &&
                                    this.responseText
                                ) {
                                    json =
                                        JSON.parse(
                                            this.responseText
                                        );
                                }

                                if (json) {
                                    scanRepostObject(
                                        json
                                    );
                                }

                            } catch (e) {}
                        }
                    );
                }

                const shortThreadPromise = shouldRepairShortOwnThreads(this.__rtUrl)
                    ? previewShortOwnThreadDetails(this.__rtUrl, {
                        headers: this.__rtRequestHeaders,
                        credentials: 'include'
                    }) : null;

                if (originalsJsonPromise || shortThreadPromise) {
                    Promise.all([
                        originalsJsonPromise,
                        shortThreadPromise
                    ]).then(([originalsJson, shortThreadDetails]) => {
                        this.__shortOwnThreadDetails = shortThreadDetails || [];

                        this.__standaloneMentionOriginalsJson =
                            originalsJson;
                        originalRepostSend.apply(this, args);
                    });
                    return undefined;
                }

                return originalRepostSend.apply(this, args);
            };
    }

    const RepostFetch =
        pageWindow.fetch;

    function fetchOriginalsTimelineForReplies(
        requestUrl,
        requestInput,
        requestInit,
        requestProfile = getStandaloneRequestProfile()
    ) {
        const originalsUrl =
            buildOriginalsTimelineUrl(requestUrl);



        if (!originalsUrl || typeof RepostFetch !== 'function') {
            return Promise.resolve(null);
        }

        let init = requestInit;

        if (
            typeof pageWindow.Request === 'function' &&
            requestInput instanceof pageWindow.Request
        ) {
            init = {
                method: requestInput.method,
                headers: requestInput.headers,
                credentials: requestInput.credentials,
                mode: requestInput.mode,
                cache: requestInput.cache,
                redirect: requestInput.redirect,
                referrer: requestInput.referrer,
                referrerPolicy: requestInput.referrerPolicy,
                integrity: requestInput.integrity,
                signal: requestInput.signal
            };
        }

        return RepostFetch.call(
            pageWindow,
            originalsUrl,
            init
        ).then(response => {

            if (!response?.ok) return null;
            return response.json().then(json=>{
                registerStandaloneOriginals(json,requestProfile);
                return json;
            });
        }).catch(error => {

            return null;
        });
    }

    if (typeof RepostFetch === 'function') {
        pageWindow.fetch =
            async function (...args) {
                const requestUrl =
                    typeof args[0] === 'string'
                        ? args[0]
                        : args[0]?.url || '';

                if (isRepliesProfileTimelineRequest(requestUrl)) {

                }

                if (String(requestUrl).includes('/TweetDetail?')) {

                }

                rememberOriginalsTimelineOperationId(
                    requestUrl
                );

                rememberStandaloneRequest(requestUrl,args[0],args[1]);
                const originalsJsonPromise =
                    shouldAddStandaloneMentionsToReplies(
                        requestUrl
                    )
                        ? fetchOriginalsTimelineForReplies(
                            requestUrl,
                            args[0],
                            args[1]
                        )
                        : null;

                let deletionIdPromise=null;
                if (/\/DeleteTweet(?:\?|$)/.test(String(requestUrl))) {
                    const body=args[1]?.body;
                    deletionIdPromise=body!==undefined
                        ? Promise.resolve(getDeletedMentionRequestId(requestUrl,body))
                        : args[0] instanceof pageWindow.Request
                            ? args[0].clone().text().then(text=>getDeletedMentionRequestId(requestUrl,text)).catch(()=>'')
                            : Promise.resolve('');
                }
                const response =
                    await RepostFetch.apply(
                        this,
                        args
                    );

                if (deletionIdPromise && response.ok) {
                    Promise.all([deletionIdPromise,response.clone().json()])
                        .then(([id,json])=>applySuccessfulMentionDeletion(id,json)).catch(()=>{});
                }

                const photoProfile = photoFeedProfile();
                if (shouldCaptureNativePhotoPage(requestUrl)) {
                    const options = {headers:args[1]?.headers || args[0]?.headers,credentials:'same-origin'};
                    response.clone().json().then(json => acceptPhotoFeedPage(photoProfile,requestUrl,options,json)).catch(() => {});
                }

                if (isProfileMetadataRequest(requestUrl)) {
                    try {
                        const profileJson =
                            await response.clone().json();
                        rememberProfilePinnedMetadata(profileJson);
                    }
                    catch (e) {}
                }

                if (isTimelineRequest(String(requestUrl))) {
                    response.clone().json().then(function (json) {
                        scanRepostObject(json);
                    }).catch(function () {});
                }

                if (!isAllProfileTimelineRequest(requestUrl)) {
                    return response;
                }

                let filteredJson = null;
                let filteredText = '';

                try {
                    const originalText =
                        await response.clone().text();

                    filteredJson =
                        JSON.parse(originalText);

                    const shortThreadDetails = shouldRepairShortOwnThreads(requestUrl)
                        ? await fetchShortOwnThreadDetails(
                            filteredJson, requestUrl,
                            args[0] instanceof pageWindow.Request
                                ? { headers: args[0].headers, credentials: args[0].credentials, ...args[1] }
                                : args[1]
                        ) : [];
                    let changed = filterAllTimelineJson(
                        filteredJson,
                        requestUrl,
                        shortThreadDetails
                    );

                    if (originalsJsonPromise) {
                        const originalsJson =
                            await originalsJsonPromise;

                        if (
                            originalsJson &&
                            mergeStandaloneMentionsIntoReplies(
                                filteredJson,
                                originalsJson
                            )
                        ) {
                            changed = true;
                        }
                    }

                    if (!changed) {
                        // Do not wrap an unchanged Response. X keeps the
                        // original object in its virtual timeline cache and
                        // needs its native identity when restoring entries
                        // that have scrolled out of view.
                        return response;
                    }

                    filteredText =
                        JSON.stringify(filteredJson);
                }
                catch (e) {
                    return response;
                }

                return new Proxy(
                    response,
                    {
                        get: function (
                            target,
                            property
                        ) {
                            if (property === 'json') {
                                return async function () {

                                    return filteredJson;
                                };
                            }

                            if (property === 'text') {
                                return async function () {

                                    return filteredText;
                                };
                            }

                            const value =
                                Reflect.get(
                                    target,
                                    property,
                                    target
                                );

                            return typeof value === 'function'
                                ? value.bind(target)
                                : value;
                        }
                    }
                );
            };
    }

    setInterval(
        refreshRepostTimestamps,
        1000
    );



    // ============================================================
    // React onClick handler
    // ============================================================



    // ============================================================
    // Link click handling
    // ============================================================

    function isUserSelectionOnlyContext(userCell) {
        return Boolean(
            userCell.closest(
                '[role="dialog"], ' +
                '[data-testid="sheetDialog"]'
            ) ||
            /^\/i\/flow\/(?:report|appeal)/.test(
                location.pathname
            )
        );
    }

    document.addEventListener(
        'click',
        function (event) {
            const directSearchUser =
                event.target.closest?.(
                    '[data-testid="TypeaheadUser"]'
                );

            const recentSearchItem =
                event.target.closest?.(
                    '[data-testid="typeaheadRecentSearchesItem"]'
                );

            const recentSearchUser =
                recentSearchItem
                    ? event.target.closest?.(
                        '[data-testid="UserCell"]'
                    )
                    : null;

            const userCell =
                directSearchUser ||
                recentSearchUser;

            if (userCell) {
                const clickedButton =
                    event.target.closest?.(
                        'button'
                    );

                if (
                    !clickedButton ||
                    clickedButton === userCell
                ) {
                    const username =
                        getUsernameFromUserCell(
                            userCell
                        );

                    if (
                        username &&
                        isEnabled(
                            userSettings.openProfileFromAll
                        ) &&
                        !isUserSelectionOnlyContext(userCell)
                    ) {
                        event.preventDefault();
                        event.stopImmediatePropagation();

                        navigate('/' + username + '/all');

                        return;
                    }
                }
            }

            // ====================================================
            // Native Photos / Videos popup menu
            // ====================================================

            const mediaMenuItem =
                event.target.closest?.(
                    '[role="menuitem"]'
                );

            if (
                mediaMenuItem &&
                isEnabled(
                    userSettings.openMediaFromPhoto
                ) &&
                /^\/[^/]+\/media\/?$/.test(
                    location.pathname
                )
            ) {
                const currentFilter =
                    new URL(location.href)
                        .searchParams
                        .get('filter');

                const isCurrentItem = Boolean(
                    mediaMenuItem.querySelector('svg') ||
                    mediaMenuItem.getAttribute(
                        'aria-checked'
                    ) === 'true' ||
                    mediaMenuItem.getAttribute(
                        'aria-selected'
                    ) === 'true'
                );

                let selectedFilter = null;

                if (
                    currentFilter === 'photo' ||
                    currentFilter === 'video'
                ) {
                    selectedFilter =
                        isCurrentItem
                            ? currentFilter
                            : currentFilter === 'photo'
                                ? 'video'
                                : 'photo';
                }

                if (selectedFilter) {
                    const mediaPath =
                        location.pathname.replace(/\/$/, '');

            	  // ====================================================
                    setTimeout(
                        function () {
                            navigate(
                                mediaPath,
                                '?filter=' + selectedFilter
                            );
                        },
                        0
                    );

                    return;
                }
            }

            const link =
                event.target.closest?.(
                    'a[href]'
                );

            if (!link) {
                return;
            }

            const url =
                new URL(
                    link.href,
                    location.origin
                );

            if (
                url.origin !== location.origin
            ) {
                return;
            }

            const path =
                url.pathname.replace(
                    /\/$/,
                    ''
                );

            const ctrlShift =
                event.ctrlKey &&
                event.shiftKey;

            // ====================================================
            // Media
            // ====================================================

            if (
                /^\/[^/]+\/media$/.test(path)
            ) {
                const currentMediaPath =
                    location.pathname.replace(
                        /\/$/,
                        ''
                    );

                const currentFilter =
                    new URL(location.href)
                        .searchParams
                        .get('filter');

   	   // ============================================================

                if (
                    !ctrlShift &&
                    isEnabled(
                        userSettings.openMediaFromPhoto
                    ) &&
                    /^\/[^/]+\/media$/.test(
                        currentMediaPath
                    ) &&
                    (
                        currentFilter === 'photo' ||
                        currentFilter === 'video'
                    )
                ) {
                    return;
                }

                event.preventDefault();
                event.stopImmediatePropagation();

                tryPatchFeatureSwitch();

                if (ctrlShift) {
                    if (
                        currentFilter === 'photo'
                    ) {
                        navigate(
                            path,
                            '?filter=video'
                        );

                        return;
                    }

                    if (
                        currentFilter === 'video'
                    ) {
                        navigate(
                            path,
                            '?filter=photo'
                        );

                        return;
                    }

                    navigate(
                        path,
                        '?filter=photo'
                    );

                    return;
                }

                // Normal click → selected default Media view
                if (isNewXUi()) {navigate(path);}
                else if (
                    isEnabled(
                        userSettings.openMediaFromPhoto
                    )
                ) {
                    navigate(
                        path,
                        '?filter=photo'
                    );
                } else {
                    navigate(path);
                }

                return;
            }

            // ====================================================
            // Profile / Posts
            // ====================================================

            const profileMatch =
                path.match(
                    /^\/([^/]+)$/
                );

            if (!profileMatch) {
                return;
            }

            const username =
                profileMatch[1];

            if (!isProfileUsername(username)) {
                return;
            }

            if (
                !isEnabled(
                    userSettings.openProfileFromAll
                )
            ) {
                return;
            }

            const profilePath =
                '/' + username;

            const allPath =
                profilePath + '/all';

            const tabList =
                link.closest(
                    '[role="tablist"]'
                );

            // ----------------------------------------------------
            // Posts tab at the top of the profile
            // ----------------------------------------------------

            if (tabList) {
                const currentPath =
                    location.pathname.replace(
                        /\/$/,
                        ''
                    );

                if (ctrlShift) {
                    //
                    if (
                        currentPath ===
                            profilePath ||
                        currentPath ===
                            allPath
                    ) {
                        return;
                    }

                    //
                    event.preventDefault();
                    event.stopImmediatePropagation();

                    navigate(profilePath);

                    return;
                }

                //
                if (
                    currentPath ===
                        profilePath ||
                    currentPath ===
                        allPath
                ) {
                    return;
                }

                //
                event.preventDefault();
                event.stopImmediatePropagation();

                navigate(allPath);

                return;
            }

            // ----------------------------------------------------
            // Regular profile links
            // ----------------------------------------------------

            if (ctrlShift) {
                event.preventDefault();
                event.stopImmediatePropagation();

                navigate(profilePath);

                return;
            }

            event.preventDefault();
            event.stopImmediatePropagation();

            navigate(allPath);
        },
        true
    );

    // ============================================================

    const hiddenOtherMentionClass =
        'x-hidden-other-mention';

    const hideOtherMentionsActiveClass =
        'x-hide-other-mentions-active';

    const hiddenAllReplyLinkClass =
        'x-hidden-all-reply-link';

    const allConversationEndClass =
        'x-all-conversation-end';

    const allConversationStartClass =
        'x-all-conversation-start';

    const hiddenReplyMarkerClass =
        'x-hidden-reply-marker';

    ensureNativeRowStyle();
    const nativeReplyStyle=document.createElement('style');
    nativeReplyStyle.textContent='.x-native-all-reply-hidden{display:none!important}';
    (document.head || document.documentElement).appendChild(nativeReplyStyle);
    const hiddenOtherMentionStyle =
        document.createElement('style');

    hiddenOtherMentionStyle.textContent =
        `.${hideOtherMentionsActiveClass} ` +
        `.${hiddenOtherMentionClass},` +
        `.${hideOtherMentionsActiveClass} ` +
        `.${hiddenAllReplyLinkClass}{` +
        'display:none!important;}' +
        `.${allConversationEndClass}{` +
        'border-bottom:1px solid rgba(127,127,127,.35)!important;' +
        'box-sizing:border-box;}' +
        `.${allConversationStartClass}{` +
        'border-top:1px solid rgba(127,127,127,.35)!important;' +
        'box-sizing:border-box;}';

    (document.head || document.documentElement)
        .appendChild(hiddenOtherMentionStyle);

    function getAllCellTweetId(cell) {
        return cell.querySelector(
            'article[data-testid="tweet"] ' +
            'time[datetime]'
        )?.closest(
            'a[href*="/status/"]'
        )?.getAttribute('href')
            ?.match(/\/status\/(\d+)/)?.[1] || '';
    }


    let pendingAllMentionRefresh = false;

    const hiddenAllCellObserver =
        new MutationObserver(function (records) {
            if (isNewXUi()) return;
            const match =
                location.pathname.match(
                    /^\/([A-Za-z0-9_]{1,15})\/all\/?$/
                );

            if (
                !match ||
                !isEnabled(
                    userSettings.hideOtherMentionsInAll
                )
            ) {
                return;
            }

            let hasRelevantCell = false;

            for (const record of records) {
                const targetCell =
                    record.target
                        ?.closest?.(
                            '[data-testid="cellInnerDiv"]'
                        );

                if (targetCell) {
                    hasRelevantCell = true;
                    break;
                }

                for (const node of record.addedNodes) {
                    if (node.nodeType !== 1) {
                        continue;
                    }

                    const addedCell =
                        node.matches(
                            '[data-testid="cellInnerDiv"]'
                        )
                            ? node
                            : node.closest(
                                '[data-testid="cellInnerDiv"]'
                            );

                    if (addedCell) {
                        hasRelevantCell = true;
                        break;
                    }

                    if (
                        node.querySelector(
                            '[data-testid="cellInnerDiv"]'
                        )
                    ) {
                        hasRelevantCell = true;
                        break;
                    }
                }

                if (hasRelevantCell) break;
            }

            if (
                !hasRelevantCell ||
                pendingAllMentionRefresh
            ) {
                return;
            }

            pendingAllMentionRefresh = true;

            requestAnimationFrame(function () {
                pendingAllMentionRefresh = false;
                refreshOtherMentionsInAll();
            });
        });

    hiddenAllCellObserver.observe(
        document.documentElement,
        {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['href']
        }
    );

    function getAuthenticatedUsername() {
        if (isNewXUi()) {const handle = modernXViewerHandle(); if (handle) return handle;}
        let userId = '';

        const cookieMatch =
            document.cookie.match(
                /(?:^|;\s*)twid=([^;]+)/
            );

        if (cookieMatch) {
            try {
                userId =
                    decodeURIComponent(cookieMatch[1])
                        .match(/(?:^|\D)(\d{5,})(?:\D|$)/)?.[1] || '';
            }
            catch (e) {}
        }

        const profileLink =
            document.querySelector(
                'a[data-testid="AppTabBar_Profile_Link"][href]'
            );

        const profileMatch =
            profileLink
                ?.getAttribute('href')
                ?.match(
                    /^\/([A-Za-z0-9_]{1,15})\/?$/
                );

        if (profileMatch) {
            if (userId) {
                try {
                    localStorage.setItem(
                        'x-default-all-login-username-' + userId,
                        profileMatch[1]
                    );
                }
                catch (e) {}
            }

            return profileMatch[1];
        }

        const accountAvatar =
            document.querySelector(
                '[data-testid="SideNav_AccountSwitcher_Button"] ' +
                '[data-testid^="UserAvatar-Container-"]'
            );

        const accountUsername =
            accountAvatar
                ?.getAttribute('data-testid')
                ?.replace(
                    'UserAvatar-Container-',
                    ''
                ) || '';

        if (
            /^[A-Za-z0-9_]{1,15}$/.test(
                accountUsername
            )
        ) {
            if (userId) {
                try {
                    localStorage.setItem(
                        'x-default-all-login-username-' + userId,
                        accountUsername
                    );
                }
                catch (e) {}
            }

            return accountUsername;
        }

        if (!userId) {
            return '';
        }

        const responseUsername =
            usernamesById.get(userId) || '';

        if (responseUsername) {
            try {
                localStorage.setItem(
                    'x-default-all-login-username-' + userId,
                    responseUsername
                );
            }
            catch (e) {}

            return responseUsername;
        }

        try {
            return (
                localStorage.getItem(
                    'x-default-all-login-username-' + userId
                ) ||
                localStorage.getItem(
                    'x-analytics-login-username-' + userId
                ) ||
                ''
            );
        }
        catch (e) {}

        return '';
    }

    let lastAllTimelineScrollAt = 0;

    let lastAllTimelineInputAt = 0;

    let correctingAllTimelineScroll = false;

    window.addEventListener(
        'scroll',
        function () {
            if (!correctingAllTimelineScroll) {
                lastAllTimelineScrollAt = Date.now();
            }
        },
        true
    );

    for (const type of [
        'wheel',
        'touchmove',
        'pointerdown'
    ]) {
        window.addEventListener(
            type,
            function () {
                lastAllTimelineInputAt = Date.now();
            },
            {
                capture: true,
                passive: true
            }
        );
    }

    window.addEventListener(
        'keydown',
        function (event) {
            if (
                [
                    'ArrowUp',
                    'ArrowDown',
                    'PageUp',
                    'PageDown',
                    'Home',
                    'End',
                    ' '
                ].includes(event.key)
            ) {
                lastAllTimelineInputAt = Date.now();
            }
        },
        true
    );

    function restoreAllTimelineAnchor(
        anchor,
        anchorTop,
        inputAt
    ) {
        const restore = function () {
            if (
                !anchor?.isConnected ||
                lastAllTimelineInputAt !== inputAt ||
                !/^\/[A-Za-z0-9_]{1,15}\/all\/?$/.test(
                    location.pathname
                )
            ) {
                return;
            }

            const currentTop =
                anchor.getBoundingClientRect().top;

            const difference =
                currentTop - anchorTop;

            if (
                !Number.isFinite(difference) ||
                Math.abs(difference) < 1
            ) {
                return;
            }

            correctingAllTimelineScroll = true;

            window.scrollBy(0, difference);

            requestAnimationFrame(function () {
                correctingAllTimelineScroll = false;
            });
        };

        requestAnimationFrame(function () {
            requestAnimationFrame(restore);
        });

        setTimeout(restore, 100);
        setTimeout(restore, 250);
    }

    function refreshOtherMentionsInAll() {
        if (isNewXUi()) {refreshNativeAllReplies();return;}
        const hiddenCells =
            document.querySelectorAll(
                '.' + hiddenOtherMentionClass
            );

        const hiddenReplyLinkCells =
            document.querySelectorAll(
                '.' + hiddenAllReplyLinkClass
            );

        const conversationBoundaryCells =
            document.querySelectorAll(
                '.' + allConversationEndClass + ',' +
                '.' + allConversationStartClass
            );

        const hiddenReplyMarkers =
            document.querySelectorAll(
                '.' + hiddenReplyMarkerClass
            );

        const match =
            location.pathname.match(
                /^\/([A-Za-z0-9_]{1,15})\/all\/?$/
            );

        const profileUsername =
            match?.[1]?.toLowerCase() || '';

        const active =
            Boolean(match) &&
            isEnabled(
                userSettings.hideOtherMentionsInAll
            );

        document.documentElement.classList.toggle(
            hideOtherMentionsActiveClass,
            active
        );

        if (!active) {
            for (const cell of hiddenCells) {
                cell.classList.remove(
                    hiddenOtherMentionClass
                );
            }

            for (const cell of hiddenReplyLinkCells) {
                cell.classList.remove(
                    hiddenAllReplyLinkClass
                );
            }

            for (const cell of conversationBoundaryCells) {
                cell.classList.remove(
                    allConversationEndClass,
                    allConversationStartClass
                );
            }

            for (const marker of hiddenReplyMarkers) {
                marker.remove();
            }

            return;
        }

        const authenticatedUsername =
            getAuthenticatedUsername()
                .toLowerCase();

        if (!authenticatedUsername) {
            for (const cell of hiddenCells) {
                cell.classList.remove(
                    hiddenOtherMentionClass
                );
            }

            for (const marker of hiddenReplyMarkers) {
                marker.remove();
            }

            return;
        }

        loadFollowingCache(
            authenticatedUsername
        );

        if (
            Date.now() - lastAllTimelineScrollAt < 180
        ) {
            return;
        }

        const articleData = [];

        const cellsByTweetId =
            new Map();

        for (
            const article of
            document.querySelectorAll(
                'article[data-testid="tweet"]'
            )
        ) {
            const statusLink =
                article.querySelector(
                    'time[datetime]'
                )?.closest(
                    'a[href*="/status/"]'
                );

            const tweetId =
                statusLink
                    ?.getAttribute('href')
                    ?.match(/\/status\/(\d+)/)?.[1];

            const cell =
                article.closest(
                    '[data-testid="cellInnerDiv"]'
                );

            if (tweetId && cell) {
                cellsByTweetId.set(
                    tweetId,
                    cell
                );
            }

            const authorUsername =
                article.querySelector(
                    '[data-testid="User-Name"] a[href]'
                )?.getAttribute('href')
                    ?.match(
                        /^(?:https?:\/\/(?:x|twitter)\.com)?\/([A-Za-z0-9_]{1,15})\/?$/
                    )?.[1]
                    ?.toLowerCase() || '';

            if (tweetId && authorUsername) {
                tweetAuthors.set(
                    tweetId,
                    authorUsername
                );
            }

            articleData.push({
                article,
                tweetId
            });
        }

        const hiddenTweetIds =
            new Set();

        const rememberedTweetIds =
            getHiddenAllTweetIds(
                profileUsername,
                authenticatedUsername
            );

        const rememberedRootTweetIds =
            getMarkedAllRootTweetIds(
                profileUsername,
                authenticatedUsername
            );

        const pinnedTweetIds =
            getPinnedAllTweetIds(profileUsername);

        for (const tweetId of pinnedTweetIds) {
            rememberedTweetIds.delete(tweetId);
        }

        const retainedRootTweetIds =
            new Set(rememberedRootTweetIds);

        for (const tweetId of cellsByTweetId.keys()) {
            if (
                !pinnedTweetIds.has(tweetId) &&
                rememberedTweetIds.has(tweetId)
            ) {
                hiddenTweetIds.add(tweetId);
            }
        }

        for (
            const { article, tweetId } of
            articleData
        ) {
            if (tweetId && pinnedTweetIds.has(tweetId)) {
                article.closest(
                    '[data-testid="cellInnerDiv"]'
                )?.classList.remove(hiddenOtherMentionClass);
                continue;
            }

            const authorLink =
                article.querySelector(
                    '[data-testid="User-Name"] a[href]'
                );

            const tweetText =
                article.querySelector(
                    '[data-testid="tweetText"]'
                );

            if (!authorLink || !tweetText) {
                continue;
            }

            const authorMatch =
                authorLink.getAttribute('href')?.match(
                    /^(?:https?:\/\/(?:x|twitter)\.com)?\/([A-Za-z0-9_]{1,15})\/?$/
                );

            if (
                !authorMatch ||
                authorMatch[1].toLowerCase() !==
                    profileUsername
            ) {
                continue;
            }

            const firstTextLink =
                tweetText.querySelector('a[href]');

            const firstTextLinkText =
                firstTextLink?.textContent.trim() || '';

            const directMentionLink =
                firstTextLink &&
                firstTextLinkText.startsWith('@') &&
                tweetText.textContent
                    .trim()
                    .startsWith(firstTextLinkText)
                    ? firstTextLink
                    : null;

            const replyContext =
                article.querySelector('[data-x-reply-context]') || tweetText.parentElement
                    ?.previousElementSibling;

            const replyTargetLink =
                replyContext?.querySelector(
                    'a[href]'
                ) || null;

            const targetLink =
                directMentionLink ||
                replyTargetLink;

            const targetMatch =
                targetLink?.getAttribute('href')?.match(
                    /^(?:https?:\/\/(?:x|twitter)\.com)?\/([A-Za-z0-9_]{1,15})\/?$/
                );

            const mentionText =
                targetLink?.textContent.trim() || '';

            const replyTarget =
                tweetId
                    ? replyTargets.get(tweetId)
                    : null;

            const leadingMentionUsername =
                targetMatch &&
                mentionText.startsWith('@')
                    ? targetMatch[1]
                    : null;

            let targetUsername = replyTarget ||
                leadingMentionUsername;

            let normalizedTargetUsername =
                String(targetUsername || '')
                    .toLowerCase();

            const normalizedLeadingMentionUsername =
                String(leadingMentionUsername || '')
                    .toLowerCase();

            if (
                normalizedLeadingMentionUsername &&
                (
                    normalizedTargetUsername === profileUsername ||
                    normalizedTargetUsername === authenticatedUsername
                ) &&
                normalizedLeadingMentionUsername !== profileUsername &&
                normalizedLeadingMentionUsername !==
                    authenticatedUsername
            ) {
                targetUsername = leadingMentionUsername;
                normalizedTargetUsername =
                    normalizedLeadingMentionUsername;
            }

            if (
                tweetId &&
                (
                    normalizedTargetUsername ===
                        profileUsername ||
                    (
                        authenticatedUsername &&
                        normalizedTargetUsername ===
                            authenticatedUsername
                    )
                )
            ) {
                let ancestorId = tweetId;

                for (
                    let depth = 0;
                    ancestorId && depth < 20;
                    depth++
                ) {
                    ancestorId =
                        replyParentIds.get(ancestorId);

                    if (!ancestorId) {
                        break;
                    }

                    const ancestorTarget = String(
                        replyTargets.get(ancestorId) || ''
                    ).toLowerCase();

                    if (
                        ancestorTarget &&
                        ancestorTarget !== profileUsername &&
                        ancestorTarget !== authenticatedUsername
                    ) {
                        targetUsername = ancestorTarget;
                        normalizedTargetUsername =
                            ancestorTarget;
                        break;
                    }
                }
            }

            if (
                !targetUsername ||
                normalizedTargetUsername ===
                    profileUsername ||
                (
                    authenticatedUsername &&
                    normalizedTargetUsername ===
                        authenticatedUsername
                )
            ) {
                continue;
            }

            if (
                !isEnabled(
                    userSettings.hideFollowedMentionsInAll
                )
            ) {
                if (
                    followingByUsername.get(
                        normalizedTargetUsername
                    ) === true
                ) {
                    continue;
                }

                if (
                    !followingByUsername.has(
                        normalizedTargetUsername
                    )
                ) {
                    requestFollowLookup(
                        normalizedTargetUsername,
                        findFollowLookupLink(
                            normalizedTargetUsername,
                            targetLink
                        )
                    );

                    continue;
                }
            }

            let currentId = tweetId;

            for (
                let depth = 0;
                currentId && depth < 20;
                depth++
            ) {
                if (hiddenTweetIds.has(currentId)) {
                    break;
                }

                hiddenTweetIds.add(currentId);

                const parentId =
                    replyParentIds.get(currentId);

                if (!parentId) {
                    break;
                }

                const parentAuthor =
                    tweetAuthors.get(parentId) || '';

                const parentTarget =
                    String(
                        replyTargets.get(parentId) || ''
                    ).toLowerCase();

                if (
                    parentAuthor === profileUsername &&
                    (
                        !parentTarget ||
                        parentTarget === profileUsername ||
                        parentTarget === authenticatedUsername
                    )
                ) {
                    retainedRootTweetIds.add(parentId);
                    rememberedRootTweetIds.add(parentId);
                    break;
                }

                currentId = parentId;
            }
        }

        for (const hiddenTweetId of rememberedTweetIds) {
            let currentId = hiddenTweetId;

            for (
                let depth = 0;
                currentId && depth < 20;
                depth++
            ) {
                const parentId =
                    replyParentIds.get(currentId);

                if (!parentId) {
                    break;
                }

                const parentAuthor =
                    tweetAuthors.get(parentId) || '';

                const parentTarget =
                    String(
                        replyTargets.get(parentId) || ''
                    ).toLowerCase();

                if (
                    parentAuthor === profileUsername &&
                    (
                        !parentTarget ||
                        parentTarget === profileUsername ||
                        parentTarget === authenticatedUsername
                    )
                ) {
                    retainedRootTweetIds.add(parentId);
                    rememberedRootTweetIds.add(parentId);
                    break;
                }

                currentId = parentId;
            }
        }

        // A reply continued under the profile owner's own previous reply has
        // the owner as its direct target. If an earlier reply in that chain
        // was hidden, keep hiding its same-author descendants as well.
        // Repeat until stable because the timeline is usually newest-first.
        let addedHiddenDescendant = true;

        while (addedHiddenDescendant) {
            addedHiddenDescendant = false;

            for (const { tweetId } of articleData) {
                if (
                    !tweetId ||
                    pinnedTweetIds.has(tweetId) ||
                    hiddenTweetIds.has(tweetId) ||
                    tweetAuthors.get(tweetId) !== profileUsername
                ) {
                    continue;
                }

                const parentId =
                    replyParentIds.get(tweetId);

                if (
                    parentId &&
                    (
                        hiddenTweetIds.has(parentId) ||
                        rememberedTweetIds.has(parentId)
                    )
                ) {
                    hiddenTweetIds.add(tweetId);
                    addedHiddenDescendant = true;
                }
            }
        }

        for (const tweetId of hiddenTweetIds) {
            rememberedTweetIds.add(tweetId);
        }

        for (const tweetId of pinnedTweetIds) {
            hiddenTweetIds.delete(tweetId);
            rememberedTweetIds.delete(tweetId);
        }

        const desiredHiddenCells =
            new Set();

        for (const tweetId of hiddenTweetIds) {
            const cell =
                cellsByTweetId.get(tweetId);

            if (cell) {
                desiredHiddenCells.add(cell);
            }
        }

        const desiredHiddenReplyLinkCells =
            new Set();

        const desiredConversationEndCells =
            new Set();

        const desiredConversationStartCells =
            new Set();

        for (const tweetId of retainedRootTweetIds) {
            const cell =
                cellsByTweetId.get(tweetId);

            if (cell) {
                desiredConversationEndCells.add(cell);
            }
        }

        const orderedCells =
            Array.from(
                document.querySelectorAll(
                    '[data-testid="cellInnerDiv"]'
                )
            );

        const tweetIdsByCell =
            new Map();

        for (const [tweetId, cell] of cellsByTweetId) {
            tweetIdsByCell.set(cell, tweetId);
        }

        for (const [cell, tweetId] of tweetIdsByCell) {
            if (pinnedTweetIds.has(tweetId)) {
                desiredHiddenCells.delete(cell);
                cell.classList.remove(hiddenOtherMentionClass);
                continue;
            }

            const authorUsername =
                tweetAuthors.get(tweetId) || '';

            if (
                !authorUsername ||
                authorUsername === profileUsername ||
                authorUsername === authenticatedUsername
            ) {
                continue;
            }

            const article = cell.querySelector(
                'article[data-testid="tweet"]'
            );

            if (
                !article?.querySelector(
                    '.r-1bnu78o.r-f8sm7e.r-m5arl1' +
                    '.r-16y2uox.r-14gqq1x'
                )
            ) {
                continue;
            }

            if (
                !isEnabled(
                    userSettings.hideFollowedMentionsInAll
                )
            ) {
                if (
                    followingByUsername.get(authorUsername) ===
                        true
                ) {
                    continue;
                }

                if (!followingByUsername.has(authorUsername)) {
                    requestFollowLookup(
                        authorUsername,
                        findFollowLookupLink(
                            authorUsername,
                            article.querySelector(
                                `[href="/${authorUsername}"]`
                            )
                        )
                    );
                    continue;
                }
            }

            hiddenTweetIds.add(tweetId);
            rememberedTweetIds.add(tweetId);
            desiredHiddenCells.add(cell);
        }

        for (
            let index = 0;
            index < orderedCells.length;
            index++
        ) {
            const cell = orderedCells[index];

            const tweetId = tweetIdsByCell.get(cell);

            if (
                !tweetId ||
                tweetAuthors.get(tweetId) !==
                    profileUsername
            ) {
                continue;
            }

            const article = cell.querySelector(
                'article[data-testid="tweet"]'
            );

            if (
                !article?.querySelector(
                    '.r-1bnu78o.r-f8sm7e.r-m5arl1' +
                    '.r-16y2uox.r-14gqq1x'
                )
            ) {
                continue;
            }

            for (
                let nextIndex = index + 1;
                nextIndex < orderedCells.length;
                nextIndex++
            ) {
                const nextCell = orderedCells[nextIndex];

                if (!tweetIdsByCell.has(nextCell)) {
                    continue;
                }

                if (desiredHiddenCells.has(nextCell)) {
                    desiredConversationEndCells.add(cell);
                    rememberedRootTweetIds.add(tweetId);
                }

                break;
            }
        }

        for (
            let index = 0;
            index < orderedCells.length;
            index++
        ) {
            const cell = orderedCells[index];

            if (
                cell.querySelector(
                    'article[data-testid="tweet"]'
                )
            ) {
                continue;
            }

            const rootId =
                cell.querySelector(
                    'a[href^="/i/status/"]'
                )?.getAttribute('href')
                    ?.match(/\/i\/status\/(\d+)/)?.[1];

            if (!rootId) {
                continue;
            }

            let nextTweetCell = null;

            for (
                let nextIndex = index + 1;
                nextIndex < orderedCells.length;
                nextIndex++
            ) {
                if (
                    tweetIdsByCell.has(
                        orderedCells[nextIndex]
                    )
                ) {
                    nextTweetCell =
                        orderedCells[nextIndex];
                    break;
                }
            }

            if (
                !nextTweetCell ||
                !desiredHiddenCells.has(nextTweetCell)
            ) {
                continue;
            }

            desiredHiddenReplyLinkCells.add(cell);

            const rootCell =
                cellsByTweetId.get(rootId);

            const rootAuthor =
                tweetAuthors.get(rootId) || '';

            if (
                rootCell &&
                rootAuthor !== profileUsername
            ) {
                desiredHiddenCells.add(rootCell);
                rememberedTweetIds.add(rootId);

                for (
                    let nextIndex = index + 1;
                    nextIndex < orderedCells.length;
                    nextIndex++
                ) {
                    const nextCell =
                        orderedCells[nextIndex];

                    if (
                        tweetIdsByCell.has(nextCell) &&
                        !desiredHiddenCells.has(nextCell)
                    ) {
                        desiredConversationStartCells.add(
                            nextCell
                        );
                        break;
                    }
                }
            }
            else if (rootCell) {
                desiredConversationEndCells.add(
                    rootCell
                );
                rememberedRootTweetIds.add(rootId);
            }
        }

        for (const cell of hiddenReplyLinkCells) {
            if (!desiredHiddenReplyLinkCells.has(cell)) {
                cell.classList.remove(
                    hiddenAllReplyLinkClass
                );
            }
        }

        for (const cell of desiredHiddenReplyLinkCells) {
            cell.classList.add(
                hiddenAllReplyLinkClass
            );
        }

        for (const cell of conversationBoundaryCells) {
            if (!desiredConversationEndCells.has(cell)) {
                cell.classList.remove(
                    allConversationEndClass
                );
            }

            if (!desiredConversationStartCells.has(cell)) {
                cell.classList.remove(
                    allConversationStartClass
                );
            }
        }

        for (const cell of desiredConversationEndCells) {
            cell.classList.add(
                allConversationEndClass
            );
        }

        for (const cell of desiredConversationStartCells) {
            cell.classList.add(
                allConversationStartClass
            );
        }

        const showHiddenReplyMarker =
            isEnabled(
                userSettings.showHiddenReplyMarker
            );

        for (const marker of hiddenReplyMarkers) {
            const cell = marker.closest(
                '[data-testid="cellInnerDiv"]'
            );

            if (
                !showHiddenReplyMarker ||
                !desiredConversationEndCells.has(cell)
            ) {
                marker.remove();
            }
        }

        if (showHiddenReplyMarker) {
            for (const cell of desiredConversationEndCells) {
                const article = cell.querySelector(
                    'article[data-testid="tweet"]'
                );

                const avatar = article?.querySelector(
                    '[data-testid^="UserAvatar-Container-"]'
                );

                const statusLink = article?.querySelector(
                    'time[datetime]'
                )?.closest('a[href*="/status/"]');

                const tweetId = statusLink
                    ?.getAttribute('href')
                    ?.match(/\/status\/(\d+)/)?.[1];

                if (!avatar || !tweetId) {
                    continue;
                }

                let marker = cell.querySelector(
                    '.' + hiddenReplyMarkerClass
                );

                if (!marker) {
                    marker = document.createElement('div');
                    marker.className = hiddenReplyMarkerClass;
                    marker.innerHTML =
                        '<svg viewBox="0 -960 960 960" ' +
                        'aria-hidden="true" style="width:18px;' +
                        'height:18px;display:block;fill:currentColor;' +
                        'flex:0 0 18px">' +
                        '<path d="M480-360 280-560h400L480-360Z"/>' +
                        '</svg>';
                    cell.appendChild(marker);
                }

                const cellRect =
                    cell.getBoundingClientRect();

                const avatarRect =
                    avatar.getBoundingClientRect();

                const quoteWrapper = article.querySelector(
                    '.x-tweet-direct-buttons' +
                    '[data-mobile-slot="quotes"]' +
                    '[data-below-avatar="true"]'
                );

                const quoteRect = quoteWrapper
                    ?.getBoundingClientRect();

                const markerTop = quoteRect
                    ? quoteRect.bottom - cellRect.top + 3
                    : avatarRect.bottom - cellRect.top + 1;

                marker.dataset.tweetId = tweetId;
                marker.style.cssText = `
                    position: absolute;
                    left: ${
                        avatarRect.left -
                        cellRect.left +
                        avatarRect.width / 2 - 8
                    }px;
                    top: ${markerTop}px;
                    z-index: 3;
                    width: 16px;
                    height: 16px;
                    padding: 0;
                    border: 0;
                    border-radius: 50%;
                    box-sizing: border-box;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    overflow: visible;
                    background: ${
                        isLightTheme()
                            ? '#ffffff'
                            : '#000000'
                    };
                    color: ${getAccentColor()};
                    pointer-events: none;
                `;
            }
        }

        for (const tweetId of pinnedTweetIds) {
            const cell = cellsByTweetId.get(tweetId);
            if (!cell) continue;
            hiddenTweetIds.delete(tweetId);
            rememberedTweetIds.delete(tweetId);
            desiredHiddenCells.delete(cell);
            cell.classList.remove(hiddenOtherMentionClass);
        }

        const cellsToShow =
            Array.from(hiddenCells).filter(
                cell => {
                    if (desiredHiddenCells.has(cell)) {
                        return false;
                    }

                    const currentTweetId =
                        getAllCellTweetId(cell);

                    return Boolean(currentTweetId) &&
                        !rememberedTweetIds.has(
                            currentTweetId
                        );
                }
            );

        const cellsToHide =
            Array.from(desiredHiddenCells).filter(
                cell => !cell.classList.contains(
                    hiddenOtherMentionClass
                )
            );

        if (!cellsToShow.length && !cellsToHide.length) {
            return;
        }

        const anchor =
            Array.from(
                new Set(cellsByTweetId.values())
            ).map(cell => ({
                cell,
                rect: cell.getBoundingClientRect()
            })).filter(item =>
                !desiredHiddenCells.has(item.cell) &&
                item.rect.height > 0 &&
                item.rect.bottom > 0 &&
                item.rect.top < window.innerHeight
            ).sort((left, right) =>
                left.rect.top - right.rect.top
            )[0] || null;

        const inputAt =
            lastAllTimelineInputAt;

        for (const cell of cellsToShow) {
            cell.classList.remove(
                hiddenOtherMentionClass
            );
        }

        for (const cell of cellsToHide) {
            cell.classList.add(
                hiddenOtherMentionClass
            );
        }

        if (anchor) {
            restoreAllTimelineAnchor(
                anchor.cell,
                anchor.rect.top,
                inputAt
            );
        }
    }

    // ============================================================

    const hiddenHomeMentionClass =
        'x-hidden-home-mention';

    const hiddenHomeReplyLinkClass =
        'x-hidden-home-reply-link';

    const hideHomeMentionsActiveClass =
        'x-hide-home-mentions-active';

    const automaticHoverLookupClass =
        'x-automatic-hover-lookup';

    const automaticHoverLinkClass =
        'x-automatic-hover-link';

    const rememberedHiddenHomeTweetIds =
        new Set();

    let pendingFollowLookup = null;

    let hoverMaskReleaseTimer = null;

    const followLookupAttempts =
        new Map();

    document.addEventListener(
        'click',
        function (event) {
            const button =
                event.target.closest?.(
                    '[data-testid$="-follow"], ' +
                    '[data-testid$="-unfollow"]'
                );

            if (!button) {
                return;
            }

            const avatar =
                button.closest(
                    '[data-testid="hoverCardParent"]'
                )?.querySelector(
                    '[data-testid^="UserAvatar-Container-"]' +
                    ':not([data-testid="UserAvatar-Container-unknown"])'
                );

            const avatarUsername =
                avatar
                    ?.getAttribute('data-testid')
                    ?.replace(
                        'UserAvatar-Container-',
                        ''
                    ) || '';

            const testId =
                button.getAttribute('data-testid') || '';

            const userKey =
                testId.replace(
                    /-(?:un)?follow$/,
                    ''
                );

            const pathUsername =
                location.pathname.match(
                    /^\/([A-Za-z0-9_]{1,15})(?:\/|$)/
                )?.[1] || '';

            const profileUsername =
                pathUsername &&
                isProfileUsername(pathUsername)
                    ? pathUsername
                    : '';

            const username =
                avatarUsername ||
                usernamesById.get(userKey) ||
                profileUsername ||
                (
                    /^[A-Za-z0-9_]{1,15}$/.test(userKey)
                        ? userKey
                        : ''
                );

            if (
                !/^[A-Za-z0-9_]{1,15}$/.test(username)
            ) {
                return;
            }

            const normalizedUsername =
                username.toLowerCase();

            const following =
                testId.endsWith('-follow');

            followingByUsername.set(
                normalizedUsername,
                following
            );

            rememberedHiddenHomeTweetIds.clear();

            hiddenAllTweetIdsByContext.clear();
            markedAllRootTweetIdsByContext.clear();

            saveFollowingCache(
                getAuthenticatedUsername()
                    .toLowerCase(),
                normalizedUsername,
                following
            );

            followLookupAttempts.delete(
                normalizedUsername
            );
        },
        true
    );

    hiddenOtherMentionStyle.textContent +=
        `.${hideHomeMentionsActiveClass} ` +
        `.${hiddenHomeMentionClass},` +
        `.${hideHomeMentionsActiveClass} ` +
        `.${hiddenHomeReplyLinkClass}{display:none!important;}` +
        `.${automaticHoverLookupClass} ` +
        '[data-testid="hoverCardParent"]{' +
        'visibility:hidden!important;' +
        'pointer-events:none!important;}' +
        `.${automaticHoverLinkClass},` +
        `.${automaticHoverLinkClass} *{` +
        'text-decoration:none!important;}';

    function refreshRememberedHomeCell(cell) {
        const active =
            /^\/home\/?$/.test(location.pathname) &&
            isEnabled(
                userSettings.hideUnfollowedMentionsInHome
            );

        if (!active) {
            cell.classList.remove(
                hiddenHomeMentionClass
            );

            return;
        }

        const tweetId =
            cell.querySelector(
                'article[data-testid="tweet"] ' +
                'a[href*="/status/"] time[datetime]'
            )?.closest('a')
                ?.getAttribute('href')
                ?.match(/\/status\/(\d+)/)?.[1];

        cell.classList.toggle(
            hiddenHomeMentionClass,
            Boolean(
                tweetId &&
                rememberedHiddenHomeTweetIds.has(tweetId)
            )
        );
    }

    const hiddenHomeCellObserver =
        new MutationObserver(function (records) {
            const cells = new Set();

            for (const record of records) {
                const targetCell =
                    record.target?.closest?.(
                        '[data-testid="cellInnerDiv"]'
                    );

                if (targetCell) {
                    cells.add(targetCell);
                }

                for (const node of record.addedNodes) {
                    if (!(node instanceof Element)) {
                        continue;
                    }

                    const addedCell =
                        node.matches(
                            '[data-testid="cellInnerDiv"]'
                        )
                            ? node
                            : node.closest(
                                '[data-testid="cellInnerDiv"]'
                            );

                    if (addedCell) {
                        cells.add(addedCell);
                    }

                    for (const cell of
                        node.querySelectorAll(
                            '[data-testid="cellInnerDiv"]'
                        )) {
                        cells.add(cell);
                    }
                }
            }

            for (const cell of cells) {
                refreshRememberedHomeCell(cell);
            }
        });

    hiddenHomeCellObserver.observe(
        document.documentElement,
        {
            childList: true,
            subtree: true
        }
    );

    function scheduleHoverMaskRelease() {
        if (hoverMaskReleaseTimer) {
            clearTimeout(
                hoverMaskReleaseTimer
            );
        }

        const startedAt =
            Date.now();

        const release = function () {
            if (pendingFollowLookup) {
                hoverMaskReleaseTimer = null;
                return;
            }

            if (
                document.querySelector(
                    '[data-testid="hoverCardParent"]'
                ) &&
                Date.now() - startedAt < 2000
            ) {
                hoverMaskReleaseTimer =
                    setTimeout(release, 100);

                return;
            }

            document.documentElement.classList.remove(
                automaticHoverLookupClass
            );

            hoverMaskReleaseTimer = null;
        };

        hoverMaskReleaseTimer =
            setTimeout(release, 100);
    }

    function finishFollowLookup() {
        const lookup =
            pendingFollowLookup;

        pendingFollowLookup = null;

        if (lookup?.link) {
            lookup.link.classList.remove(
                automaticHoverLinkClass
            );

            for (const type of [
                'pointerout',
                'mouseout',
                'mouseleave'
            ]) {
                try {
                    lookup.link.dispatchEvent(
                        new MouseEvent(type, {
                            bubbles: type !== 'mouseleave',
                            cancelable: true
                        })
                    );
                }
                catch (e) {}
            }
        }

        scheduleHoverMaskRelease();
    }

    function collectHoverCardRelationship() {
        for (
            const card of
            document.querySelectorAll(
                '[data-testid="hoverCardParent"]'
            )
        ) {
            const button =
                card.querySelector(
                    '[data-testid$="-follow"], ' +
                    '[data-testid$="-unfollow"]'
                );

            if (!button) {
                continue;
            }

            const avatar =
                Array.from(
                    card.querySelectorAll(
                        '[data-testid^="UserAvatar-Container-"]'
                    )
                ).find(element => {
                    const value =
                        element.getAttribute('data-testid') || '';

                    return value !==
                        'UserAvatar-Container-unknown';
                });

            const username =
                avatar
                    ?.getAttribute('data-testid')
                    ?.replace(
                        'UserAvatar-Container-',
                        ''
                    ) || '';

            if (
                !/^[A-Za-z0-9_]{1,15}$/.test(
                    username
                )
            ) {
                continue;
            }

            const testId =
                button.getAttribute('data-testid') || '';

            const normalizedUsername =
                username.toLowerCase();

            const following =
                testId.endsWith('-unfollow');

            if (
                !followingCachedUsernames.has(
                    normalizedUsername
                )
            ) {
                followingByUsername.set(
                    normalizedUsername,
                    following
                );

                saveFollowingCache(
                    getAuthenticatedUsername()
                        .toLowerCase(),
                    normalizedUsername,
                    following
                );

                hiddenAllTweetIdsByContext.clear();
                markedAllRootTweetIdsByContext.clear();
            }

            if (
                pendingFollowLookup &&
                pendingFollowLookup.username ===
                    username.toLowerCase()
            ) {
                finishFollowLookup();
            }
        }
    }

    function requestFollowLookup(username, link) {
        if (
            pendingFollowLookup ||
            !link ||
            !link.isConnected ||
            document.querySelector(
                '[data-testid="hoverCardParent"]'
            )
        ) {
            return;
        }

        const attempts =
            followLookupAttempts.get(username) || 0;

        if (attempts >= 2) {
            return;
        }

        followLookupAttempts.set(
            username,
            attempts + 1
        );

        if (hoverMaskReleaseTimer) {
            clearTimeout(
                hoverMaskReleaseTimer
            );

            hoverMaskReleaseTimer = null;
        }

        pendingFollowLookup = {
            username,
            link,
            startedAt: Date.now()
        };

        document.documentElement.classList.add(
            automaticHoverLookupClass
        );

        link.classList.add(
            automaticHoverLinkClass
        );

        for (const type of [
            'pointerover',
            'mouseover',
            'mouseenter'
        ]) {
            try {
                link.dispatchEvent(
                    new MouseEvent(type, {
                        bubbles: type !== 'mouseenter',
                        cancelable: true
                    })
                );
            }
            catch (e) {
                finishFollowLookup();
                break;
            }
        }
    }

    function refreshFollowLookup() {
        collectHoverCardRelationship();

        const allLookupActive =
            /^\/[A-Za-z0-9_]{1,15}\/all\/?$/.test(
                location.pathname
            ) &&
            isEnabled(
                userSettings.hideOtherMentionsInAll
            ) &&
            !isEnabled(
                userSettings.hideFollowedMentionsInAll
            );

        if (
            pendingFollowLookup &&
            (
                (
                    !/^\/home\/?$/.test(
                        location.pathname
                    ) &&
                    !allLookupActive
                ) ||
                Date.now() -
                    pendingFollowLookup.startedAt >
                    1800
            )
        ) {
            finishFollowLookup();
        }
    }

    function findFollowLookupLink(
        username,
        preferredLink
    ) {
        const expected =
            '/' + username.toLowerCase();

        if (
            preferredLink
                ?.getAttribute('href')
                ?.toLowerCase() === expected
        ) {
            return preferredLink;
        }

        return Array.from(
            document.querySelectorAll('a[href]')
        ).find(link =>
            link.getAttribute('href')
                ?.toLowerCase() === expected
        ) || null;
    }

    function refreshUnfollowedMentionsInHome() {
        if (isNewXUi()) {refreshNativeHomeReplies();return;}
        const hiddenCells =
            document.querySelectorAll(
                '.' + hiddenHomeMentionClass
            );

        const hiddenReplyLinkCells =
            document.querySelectorAll(
                '.' + hiddenHomeReplyLinkClass
            );

        const active =
            /^\/home\/?$/.test(
                location.pathname
            ) &&
            isEnabled(
                userSettings.hideUnfollowedMentionsInHome
            );

        document.documentElement.classList.toggle(
            hideHomeMentionsActiveClass,
            active
        );

        if (!active) {
            rememberedHiddenHomeTweetIds.clear();

            for (const cell of hiddenCells) {
                cell.classList.remove(
                    hiddenHomeMentionClass
                );
            }

            for (const cell of hiddenReplyLinkCells) {
                cell.classList.remove(
                    hiddenHomeReplyLinkClass
                );
            }

            return;
        }

        const authenticatedUsername =
            getAuthenticatedUsername()
                .toLowerCase();

        if (!authenticatedUsername) {
            for (const cell of hiddenCells) {
                cell.classList.remove(
                    hiddenHomeMentionClass
                );
            }

            for (const cell of hiddenReplyLinkCells) {
                cell.classList.remove(
                    hiddenHomeReplyLinkClass
                );
            }

            return;
        }

        loadFollowingCache(
            authenticatedUsername
        );

        const articleData = [];

        const cellsByTweetId =
            new Map();

        for (
            const article of
            document.querySelectorAll(
                'article[data-testid="tweet"]'
            )
        ) {
            const statusLink =
                article.querySelector(
                    'time[datetime]'
                )?.closest(
                    'a[href*="/status/"]'
                );

            const statusMatch =
                statusLink
                    ?.getAttribute('href')
                    ?.match(
                        /^\/([A-Za-z0-9_]{1,15})\/status\/(\d+)/
                    );

            const tweetId =
                statusMatch?.[2];

            const authorUsername =
                statusMatch?.[1]
                    ?.toLowerCase() || '';

            const cell =
                article.closest(
                    '[data-testid="cellInnerDiv"]'
                );

            if (tweetId && authorUsername) {
                tweetAuthors.set(
                    tweetId,
                    authorUsername
                );
            }

            if (tweetId && cell) {
                cellsByTweetId.set(
                    tweetId,
                    cell
                );
            }

            articleData.push({
                article,
                tweetId,
                authorUsername
            });
        }

        const viewportHeight =
            window.innerHeight;

        articleData.sort((left, right) => {
            const score = function (article) {
                const rect =
                    article.getBoundingClientRect();

                if (
                    rect.bottom >= 0 &&
                    rect.top <= viewportHeight
                ) {
                    return [0, rect.top];
                }

                if (rect.top > viewportHeight) {
                    return [
                        1,
                        rect.top - viewportHeight
                    ];
                }

                return [2, -rect.bottom];
            };

            const leftScore =
                score(left.article);

            const rightScore =
                score(right.article);

            return leftScore[0] - rightScore[0] ||
                leftScore[1] - rightScore[1];
        });

        const hiddenTweetIds =
            new Set();

        for (
            const {
                article,
                tweetId,
                authorUsername
            } of
            articleData
        ) {
            if (
                authorUsername ===
                    authenticatedUsername
            ) {
                continue;
            }

            const tweetText =
                article.querySelector(
                    '[data-testid="tweetText"]'
                );

            if (!tweetText) {
                continue;
            }

            const firstTextLink =
                tweetText.querySelector('a[href]');

            const firstTextLinkText =
                firstTextLink?.textContent.trim() || '';

            const directMentionLink =
                firstTextLink &&
                firstTextLinkText.startsWith('@') &&
                tweetText.textContent
                    .trim()
                    .startsWith(firstTextLinkText)
                    ? firstTextLink
                    : null;

            const replyContext =
                article.querySelector('[data-x-reply-context]') || tweetText.parentElement
                    ?.previousElementSibling;

            const replyTargetLink =
                replyContext?.querySelector(
                    'a[href^="/"]'
                ) || null;

            const targetLink =
                directMentionLink ||
                replyTargetLink;

            const targetMatch =
                targetLink?.getAttribute('href')?.match(
                    /^\/([A-Za-z0-9_]{1,15})\/?$/
                );

            const mentionText =
                targetLink?.textContent.trim() || '';

            const replyTarget =
                tweetId
                    ? replyTargets.get(tweetId)
                    : null;

            let targetUsername =
                replyTarget ||
                (
                    targetMatch &&
                    mentionText.startsWith('@')
                        ? targetMatch[1]
                        : null
                );

            if (!targetUsername) {
                continue;
            }

            let normalizedTarget =
                targetUsername.toLowerCase();

            if (
                tweetId &&
                normalizedTarget === authorUsername
            ) {
                let ancestorId = tweetId;

                for (
                    let depth = 0;
                    ancestorId && depth < 20;
                    depth++
                ) {
                    ancestorId =
                        replyParentIds.get(ancestorId);

                    if (!ancestorId) {
                        break;
                    }

                    const ancestorTarget = String(
                        replyTargets.get(ancestorId) || ''
                    ).toLowerCase();

                    if (
                        ancestorTarget &&
                        ancestorTarget !== authorUsername &&
                        ancestorTarget !== authenticatedUsername
                    ) {
                        targetUsername = ancestorTarget;
                        normalizedTarget = ancestorTarget;
                        break;
                    }
                }
            }

            if (
                normalizedTarget ===
                    authenticatedUsername ||
                followingByUsername.get(
                    normalizedTarget
                )
            ) {
                continue;
            }

            if (
                !followingByUsername.has(
                    normalizedTarget
                )
            ) {
                requestFollowLookup(
                    normalizedTarget,
                    findFollowLookupLink(
                        normalizedTarget,
                        targetLink
                    )
                );

                continue;
            }

            let currentId = tweetId;

            for (
                let depth = 0;
                currentId && depth < 20;
                depth++
            ) {
                if (hiddenTweetIds.has(currentId)) {
                    break;
                }

                hiddenTweetIds.add(currentId);

                currentId =
                    replyParentIds.get(currentId);
            }
        }

        const desiredHiddenCells =
            new Set();

        for (const tweetId of hiddenTweetIds) {
            rememberedHiddenHomeTweetIds.add(tweetId);

            const cell =
                cellsByTweetId.get(tweetId);

            if (cell) {
                desiredHiddenCells.add(cell);
            }
        }

        const orderedCells = Array.from(
            document.querySelectorAll(
                '[data-testid="cellInnerDiv"]'
            )
        );

        const tweetIdsByCell = new Map();

        for (const [tweetId, cell] of cellsByTweetId) {
            tweetIdsByCell.set(cell, tweetId);
        }

        const desiredHiddenReplyLinkCells =
            new Set();

        for (
            let index = 0;
            index < orderedCells.length;
            index++
        ) {
            const cell = orderedCells[index];

            if (
                cell.querySelector(
                    'article[data-testid="tweet"]'
                ) ||
                !cell.querySelector(
                    'a[href^="/i/status/"]'
                )
            ) {
                continue;
            }

            for (
                let nextIndex = index + 1;
                nextIndex < orderedCells.length;
                nextIndex++
            ) {
                const nextCell = orderedCells[nextIndex];

                if (!tweetIdsByCell.has(nextCell)) {
                    continue;
                }

                if (desiredHiddenCells.has(nextCell)) {
                    desiredHiddenReplyLinkCells.add(cell);
                }

                break;
            }
        }

        for (
            let index = 0;
            index < orderedCells.length;
            index++
        ) {
            const cell = orderedCells[index];
            const tweetId = tweetIdsByCell.get(cell);

            if (!tweetId || desiredHiddenCells.has(cell)) {
                continue;
            }

            const article = cell.querySelector(
                'article[data-testid="tweet"]'
            );

            if (
                !article?.querySelector(
                    '.r-1bnu78o.r-f8sm7e.r-m5arl1' +
                    '.r-16y2uox.r-14gqq1x'
                )
            ) {
                continue;
            }

            let nextCell = null;

            for (
                let nextIndex = index + 1;
                nextIndex < orderedCells.length;
                nextIndex++
            ) {
                if (tweetIdsByCell.has(orderedCells[nextIndex])) {
                    nextCell = orderedCells[nextIndex];
                    break;
                }
            }

            if (!nextCell || !desiredHiddenCells.has(nextCell)) {
                continue;
            }

            const nextTweetId = tweetIdsByCell.get(nextCell);
            const authorUsername = tweetAuthors.get(tweetId) || '';
            const nextAuthorUsername =
                tweetAuthors.get(nextTweetId) || '';

            if (
                !authorUsername ||
                !nextAuthorUsername ||
                authorUsername === nextAuthorUsername
            ) {
                continue;
            }

            desiredHiddenCells.add(cell);
            rememberedHiddenHomeTweetIds.add(tweetId);
        }

        for (const cell of hiddenCells) {
            if (!desiredHiddenCells.has(cell)) {
                cell.classList.remove(
                    hiddenHomeMentionClass
                );
            }
        }

        for (const cell of desiredHiddenCells) {
            cell.classList.add(
                hiddenHomeMentionClass
            );
        }

        for (const cell of hiddenReplyLinkCells) {
            if (!desiredHiddenReplyLinkCells.has(cell)) {
                cell.classList.remove(
                    hiddenHomeReplyLinkClass
                );
            }
        }

        for (const cell of desiredHiddenReplyLinkCells) {
            cell.classList.add(
                hiddenHomeReplyLinkClass
            );
        }
    }

    // ============================================================
    // SPA support + automatic theme detection
    // ============================================================

    let lastUrl = location.href;

    setInterval(
        function () {
            if (
                location.href !== lastUrl
            ) {
                lastUrl = location.href;
            }

            if (!History_push) {
                tryFindHistory();
            }

            if (isNewXUi() && nativeRouteIsPending()) return;

            applyModernXStructure();
            applyNewXUiCompatibility();
            tryPatchFeatureSwitch();

            const currentLightTheme =
                isLightTheme();

            if (
                lastLightTheme === null ||
                currentLightTheme !==
                    lastLightTheme
            ) {
                lastLightTheme =
                    currentLightTheme;

                refreshAllShortcutButtons();
                refreshSettingsButton();
                applySettingsPopupTheme();
            }

            ensureShortcutButtons();
            ensureSettingsButton();
            positionModernXControls();
            refreshFollowLookup();
            refreshModernTimelineData();
            refreshOtherMentionsInAll();
            refreshLiveLegacyGrid();
            refreshUnifiedMedia();
            refreshUnfollowedMentionsInHome();
        },
        500
    );

    initializeLiveAllTweaks();
})();
