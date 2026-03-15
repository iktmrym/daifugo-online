// ui.js
// 画面遷移やDOMの更新を管理するクラス
class UIManager {
    constructor() {
        this.screens = {
            title: document.getElementById('title-screen'),
            lobby: document.getElementById('lobby-screen'),
            game: document.getElementById('game-screen'),
            result: document.getElementById('result-screen')
        };

        this.elements = {
            myPeerId: document.getElementById('my-peer-id'),
            hostInfo: document.getElementById('host-info'),
            inputRoomId: document.getElementById('input-room-id'),
            connStatus: document.getElementById('connection-status'),
            playersUl: document.getElementById('players-ul'),
            playerCount: document.getElementById('player-count'),
            btnStartGame: document.getElementById('btn-start-game'),
            playerHand: document.getElementById('player-hand'),
            fieldCards: document.getElementById('field-cards'),
            overlay: document.getElementById('game-overlay'),
            overlayText: document.getElementById('overlay-text'),
            opponentsArea: document.querySelector('.opponents-area'),
            turnIndicator: document.getElementById('turn-indicator'),
            toastContainer: document.getElementById('toast-container'),
            turnTimeline: document.getElementById('turn-timeline'),
            specialFxOverlay: document.getElementById('special-fx-overlay'),
            btnPlayCards: document.getElementById('btn-play-cards'),
            floatingActionContainer: document.getElementById('floating-action-container')
        };
    }

    // フローティングボタンの表示・非表示
    toggleFloatingPlayButton(show, active = false) {
        if (!this.elements.floatingActionContainer) return;
        
        if (show) {
            this.elements.floatingActionContainer.classList.remove('hidden');
        } else {
            this.elements.floatingActionContainer.classList.add('hidden');
        }

        if (this.elements.btnPlayCards) {
            this.elements.btnPlayCards.disabled = !active;
            if (active) {
                this.elements.btnPlayCards.classList.remove('disabled');
            } else {
                this.elements.btnPlayCards.classList.add('disabled');
            }
        }
    }

    showScreen(screenName) {
        Object.values(this.screens).forEach(s => {
            if (s) {
                s.classList.remove('active');
                s.classList.add('hidden');
            }
        });
        if (this.screens[screenName]) {
            this.screens[screenName].classList.remove('hidden');
            this.screens[screenName].classList.add('active');
        }
    }

    setStatus(message) {
        if (this.elements.connStatus) {
            this.elements.connStatus.innerText = message;
        }
    }

    showHostId(id) {
        this.elements.myPeerId.innerText = id;
        this.elements.hostInfo.classList.remove('hidden');
    }

    // トースト通知（さらにプレミアムなアニメーションに）
    showToast(message, duration = 3000) {
        let container = document.getElementById('toast-container');
        if (!container) {
            container = document.createElement('div');
            container.id = 'toast-container';
            container.style.cssText = 'position:fixed;top:80px;right:20px;z-index:9999;display:flex;flex-direction:column;gap:12px;';
            document.body.appendChild(container);
            this.elements.toastContainer = container;
        }

        const toast = document.createElement('div');
        toast.className = 'toast-notification glass-panel';
        toast.innerHTML = `<span style="margin-right:8px">ℹ️</span> ${message}`;
        container.appendChild(toast);

        requestAnimationFrame(() => toast.classList.add('show'));

        setTimeout(() => {
            toast.classList.remove('show');
            toast.classList.add('hide');
            setTimeout(() => toast.remove(), 400);
        }, duration);
    }

    // ターン表示（タイムラインをさらに活かす）
    showTurnIndicator(text) {
        if (this.elements.turnIndicator) {
            this.elements.turnIndicator.textContent = text;
            this.elements.turnIndicator.style.display = 'block';
        }
    }

    // プレミアム要素: ターンタイムラインの更新
    updateTurnTimeline(players, turnIndex, activePlayers, playerNames) {
        if (!this.elements.turnTimeline) return;
        this.elements.turnTimeline.innerHTML = '';
        
        players.forEach((p, idx) => {
            const isTurn = idx === turnIndex;
            const isMe = p === window.app?.network?.myId;
            const isFinished = !activePlayers.includes(p);
            const name = playerNames[p] || 'Player';
            
            const item = document.createElement('div');
            item.className = `timeline-player ${isTurn ? 'active' : ''} ${isFinished ? 'finished' : ''}`;
            
            const initials = name.substring(0, 2).toUpperCase();
            item.innerHTML = `
                <div class="avatar">${isFinished ? '🏁' : initials}</div>
                <div class="name-label" style="font-size: 0.6rem; margin-top: 2px;">${isMe ? 'YOU' : name.substring(0, 5)}</div>
            `;
            this.elements.turnTimeline.appendChild(item);
        });
    }

    updateLobbyPlayers(players, isHost, playerNames = {}, roomId = '') {
        this.elements.playersUl.innerHTML = '';
        this.elements.playerCount.innerText = players.length;

        // 部屋IDの表示
        const lobbyPeerId = document.getElementById('lobby-peer-id');
        if (lobbyPeerId && roomId) {
            lobbyPeerId.textContent = roomId;
            const lobbyIdPanel = document.getElementById('lobby-room-info');
            if (lobbyIdPanel) lobbyIdPanel.classList.remove('hidden');
        }

        // ルール変更の権限
        const rulesForm = document.getElementById('rules-form');
        if (rulesForm) {
            const inputs = rulesForm.querySelectorAll('input');
            inputs.forEach(input => input.disabled = !isHost);
        }

        players.forEach((p, idx) => {
            const li = document.createElement('li');
            li.className = 'glass-panel';
            const isMe = p === window.app?.network?.myId;
            const name = playerNames[p] || `Player ${idx + 1}`;
            const tag = isMe ? ' <small style="opacity:0.6">(あなた)</small>' : '';
            const hostTag = idx === 0 ? ' <span style="color:var(--warning)">👑</span>' : '';
            li.innerHTML = `<strong>${name}</strong>${tag}${hostTag}`;
            li.style.animation = `fadeSlideIn 0.3s ease ${idx * 0.1}s both`;
            li.style.padding = '0.8rem 1.2rem';
            li.style.marginBottom = '0.5rem';
            li.style.borderLeft = '4px solid var(--accent)';
            this.elements.playersUl.appendChild(li);
        });

        if (isHost && players.length >= 2) {
            this.elements.btnStartGame.disabled = false;
            this.elements.btnStartGame.classList.remove('disabled');
        } else if (isHost) {
            this.elements.btnStartGame.disabled = true;
            this.elements.btnStartGame.classList.add('disabled');
        }
    }

    renderOpponents(allPlayers, myId, playerNames, handCounts, currentTurnPlayer, activePlayers) {
        if (!this.elements.opponentsArea) return;
        this.elements.opponentsArea.innerHTML = '';

        const opponents = allPlayers.filter(p => p !== myId);
        opponents.forEach(p => {
            const card = document.createElement('div');
            const name = playerNames[p] || p.substring(0, 8);
            const count = handCounts[p] !== undefined ? handCounts[p] : '?';
            const isActive = activePlayers.includes(p);
            const isTurn = p === currentTurnPlayer;

            card.className = 'opponent-card glass-panel interactive';
            if (isTurn) card.classList.add('active-turn');
            if (!isActive) card.classList.add('finished');

            card.innerHTML = `
                <div class="opponent-name">${name}</div>
                <div class="opponent-hand-count">
                    ${isActive ? `<span style="font-size:1.2rem">🃏</span> <strong>${count}</strong> 枚` : '<span style="color:var(--success)">🏆 FINISHED</span>'}
                </div>
                ${isTurn && isActive ? '<div class="turn-badge">THINKING</div>' : ''}
            `;
            this.elements.opponentsArea.appendChild(card);
        });
    }

    renderHand(cards) {
        this.elements.playerHand.innerHTML = '';
        const totalCards = cards.length;
        const fanRange = totalCards > 10 ? 90 : totalCards * 8; // 広がる角度の合計
        const centerIdx = (totalCards - 1) / 2;

        cards.forEach((card, index) => {
            const cardEl = this.createCardElement(card);
            cardEl.dataset.index = index;
            
            // 扇状の計算
            const angle = (index - centerIdx) * (fanRange / Math.max(1, totalCards - 1));
            const yOffset = Math.abs(index - centerIdx) * (totalCards > 10 ? 2 : 5);
            const xOffset = (index - centerIdx) * (totalCards > 15 ? 15 : 25);

            cardEl.style.transform = `translateX(${xOffset}px) translateY(${yOffset}px) rotate(${angle}deg)`;
            cardEl.style.zIndex = index;
            
            cardEl.addEventListener('click', () => {
                cardEl.classList.toggle('selected');
                if (window.app) window.app.onCardSelectionChanged();
            });
            this.elements.playerHand.appendChild(cardEl);
        });
    }

    // 視覚的なバリデーション警告
    showInvalidSelection(indices) {
        const cards = this.elements.playerHand.querySelectorAll('.playing-card.selected');
        cards.forEach(card => {
            card.classList.add('invalid-selection');
            setTimeout(() => card.classList.remove('invalid-selection'), 500);
        });
        this.showToast('⚠️ そのカードは出せません');
    }

    renderField(cards) {
        this.elements.fieldCards.innerHTML = '';
        if (!cards || cards.length === 0) {
            this.elements.fieldCards.innerHTML = '<p class="text-secondary" style="opacity:0.4; font-weight:700; letter-spacing:0.1em">EMPTY FIELD</p>';
            return;
        }

        cards.forEach((card, idx) => {
            const cardEl = this.createCardElement(card);
            cardEl.style.animation = `cardPlay 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275) ${idx * 0.05}s both`;
            // 少しずつずらす
            cardEl.style.transform = `rotate(${(idx - cards.length/2) * 5}deg) translate(${(idx - cards.length/2) * 10}px, 0)`;
            this.elements.fieldCards.appendChild(cardEl);
        });
    }

    createCardElement(card, isFaceUp = true) {
        const div = document.createElement('div');
        div.className = 'playing-card glass-panel';

        if (!isFaceUp) {
            div.classList.add('card-back');
            const theme = window.app?.cardTheme || 'cyber';
            div.style.backgroundImage = `url('card_back_${theme}.png')`;
            div.style.backgroundSize = 'cover';
            div.innerHTML = '<div class="card-back-inner"></div>';
            return div;
        }

        const rankIcons = {
            3: '🟢', 4: '🦴', 5: '👹', 6: '🐺', 7: '🦅', 
            8: '🐗', 9: '🐉', 10: '🗿', 11: '⚔️', 12: '👸', 13: '👑', 1: '🌟', 2: '👼'
        };
        const monsterName = {
            3: 'SLIME', 4: 'SKELETON', 5: 'GOBLIN', 6: 'WOLF', 7: 'HARPY',
            8: 'ORC', 9: 'DRAKE', 10: 'GOLEM', 11: 'KNIGHT', 12: 'QUEEN', 13: 'KING', 1: 'HERO', 2: 'SAVIOR'
        };

        let display = '';
        let color = '#1a1a1a';
        let monster = rankIcons[card.number] || '❓';
        let mName = monsterName[card.number] || '';

        if (card.suit === 'joker') {
            display = 'JOKER';
            color = 'var(--text-primary)';
            mName = 'DEMON LORD';
            div.classList.add('rank-joker');
            div.innerHTML = `
                <span class="card-corner top" style="font-size:0.6rem">${display}</span>
                <div class="card-monster-bg" style="background-image: url('card_rank_joker.png'); background-size: cover; opacity: 1; border-radius: 5px;"></div>
                <div class="card-monster-name" style="color: white; text-shadow: 0 0 5px black;">${mName}</div>
                <span class="card-corner bottom" style="font-size:0.6rem">${display}${display}</span>
            `;
            return div;
        }

        const suits = { 'spades': '♠', 'hearts': '♥', 'diamonds': '♦', 'clubs': '♣' };
        const suitSymbol = suits[card.suit];
        const numDisplay = this.getNumberDisplay(card.number);

        if (card.suit === 'hearts' || card.suit === 'diamonds') color = 'var(--danger)';

        div.style.color = color;
        div.classList.add(`rank-${card.number}`);

        // 強さに応じた画像があれば表示する（現在はJokerのみ、他はアイコン）
        const monsterBg = `<div class="card-monster-bg">${monster}</div>`;

        div.innerHTML = `
            <span class="card-corner top">
                <span class="card-num">${numDisplay}</span><br>
                <span class="card-suit">${suitSymbol}</span>
            </span>
            ${monsterBg}
            <div class="card-monster-name">${mName}</div>
            <span class="suit-accent">${suitSymbol}</span>
            <span class="card-corner bottom">
                <span class="card-num">${numDisplay}</span><br>
                <span class="card-suit">${suitSymbol}</span>
            </span>
        `;
        return div;
    }

    getNumberDisplay(num) {
        if (num === 1) return 'A';
        if (num === 11) return 'J';
        if (num === 12) return 'Q';
        if (num === 13) return 'K';
        return num.toString();
    }

    // プレミアム特殊演出 (革命 / Jバック)
    setSpecialFX(type, active) {
        if (!this.elements.specialFxOverlay) return;
        const overlay = this.elements.specialFxOverlay;
        
        overlay.className = 'special-fx-overlay';
        if (active) {
            overlay.classList.remove('hidden');
            overlay.classList.add(`fx-${type}`);
            this.showToast(`🔥 ${type.toUpperCase()} ACTIVATED!`);
        } else {
            overlay.classList.add('hidden');
        }
    }

    showOverlay(text, duration = 2000) {
        this.elements.overlayText.innerHTML = text;
        this.elements.overlay.classList.remove('hidden');
        this.elements.overlay.style.animation = 'overlayFadeIn 0.3s ease forwards';
        setTimeout(() => {
            this.elements.overlay.style.animation = 'overlayFadeOut 0.5s ease forwards';
            setTimeout(() => this.elements.overlay.classList.add('hidden'), 500);
        }, duration);
    }

    showResultScreen(rankings, playerNames, isHost) {
        const resultList = document.getElementById('result-list');
        if (!resultList) return;

        resultList.innerHTML = '';
        const medals = ['🥇', '🥈', '🥉'];

        rankings.forEach((r, idx) => {
            const li = document.createElement('li');
            li.className = 'result-item glass-panel';
            li.style.animation = `fadeSlideIn 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275) ${idx * 0.15}s both`;
            const medal = medals[idx] || `${idx + 1}位`;
            const name = playerNames[r.id] || 'Unknown';
            const isMe = r.id === window.app?.network?.myId;
            
            li.innerHTML = `
                <span class="result-medal">${medal}</span>
                <span class="result-rank" style="background:var(--accent); color:white; padding:2px 8px; border-radius:10px; font-size:0.7rem; margin-right:10px">${r.rank}</span>
                <span class="result-name ${isMe ? 'is-me' : ''}" style="font-size:1.1rem">${name}${isMe ? ' <small>(YOU)</small>' : ''}</span>
            `;
            resultList.appendChild(li);
        });

        const btnPlayAgain = document.getElementById('btn-play-again');
        if (btnPlayAgain) btnPlayAgain.style.display = isHost ? 'inline-flex' : 'none';

        this.showScreen('result');
    }

    setTheme(themeName) {
        const overlays = { 'revolution': 'fx-revolution', 'jback': 'fx-jback' };
        Object.values(overlays).forEach(c => this.elements.specialFxOverlay?.classList.remove(c));
        
        if (themeName !== 'default') {
            this.setSpecialFX(themeName, true);
        } else {
            this.setSpecialFX('', false);
        }
    }
}
window.UIManager = UIManager;
