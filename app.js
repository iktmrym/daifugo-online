// app.js
// アプリ全体の制御、各クラスの統合
class App {
    constructor() {
        this.network = new GameManagerNetwork();
        this.logic = new GameLogic();
        this.ui = new UIManager();

        this.playersInRoom = [];
        this.playerNames = {};
        this.cardTheme = 'crystal';
        this.lastRankCount = 0;
        this.currentTurnPlayerId = null;

        this.setupEventListeners();
    }

    getMyName() {
        return (document.getElementById('input-player-name')?.value || 'プレイヤー').trim() || 'プレイヤー';
    }

    setupEventListeners() {
        // --- タイトル画面 ---
        document.getElementById('btn-create-room').addEventListener('click', () => {
            this.ui.setStatus('ホストとして部屋を作成中...');
            this.setupNetworkCallbacks();
            this.network.initHost();

            this.network.onIdResolved = (id) => {
                this.ui.setStatus('部屋が作成されました。');
                this.ui.showHostId(id);

                document.getElementById('lobby-peer-id').textContent = id;
                document.getElementById('lobby-room-info').classList.remove('hidden');

                this.playersInRoom = [id];
                this.playerNames[id] = this.getMyName();
                this.ui.updateLobbyPlayers(this.playersInRoom, true, this.playerNames, id);

                setTimeout(() => {
                    this.ui.showScreen('lobby');
                }, 1500);
            };
        });

        document.getElementById('btn-copy-id').addEventListener('click', () => {
            navigator.clipboard.writeText(this.network.myId).then(() => {
                this.ui.showToast('IDをコピーしました！');
            });
        });

        document.getElementById('btn-copy-lobby-id')?.addEventListener('click', () => {
            const text = document.getElementById('lobby-peer-id').textContent;
            navigator.clipboard.writeText(text).then(() => {
                this.ui.showToast('IDをコピーしました！');
            });
        });

        document.getElementById('btn-join-room').addEventListener('click', () => {
            const hostId = document.getElementById('input-room-id').value.trim();
            if (!hostId) {
                this.ui.showToast('部屋IDを入力してください');
                return;
            }
            this.ui.setStatus('部屋に接続しています...');
            this.setupNetworkCallbacks();
            this.network.initGuest(hostId);
        });

        // --- ロビー画面 ---
        document.getElementById('btn-start-game').addEventListener('click', () => {
            if (!this.network.isHost) return;
            if (this.playersInRoom.length < 2) {
                this.ui.showToast('2人以上必要です');
                return;
            }
            this.startGame();
        });

        // --- ゲーム画面 ---
        document.getElementById('btn-play-cards').addEventListener('click', () => {
            this.playSelectedCards();
        });

        document.getElementById('btn-pass').addEventListener('click', () => {
            this.handlePass();
        });

        // --- 結果画面 ---
        document.getElementById('btn-play-again')?.addEventListener('click', () => {
            if (this.network.isHost) {
                this.startGame();
            }
        });

        document.getElementById('btn-back-to-title')?.addEventListener('click', () => {
            location.reload();
        });
    }

    setupNetworkCallbacks() {
        this.network.onPlayerJoined = (peerId) => {
            console.log('Player joined:', peerId);
            if (this.network.isHost && this.playersInRoom.length < 6) {
                this.playersInRoom.push(peerId);
                this.network.sendTo(peerId, { type: 'request_name' });
            }
        };

        this.network.onPlayerDisconnected = (peerId) => {
            console.log('Player disconnected:', peerId);
            const idx = this.playersInRoom.indexOf(peerId);
            if (idx !== -1) {
                this.playersInRoom.splice(idx, 1);
                delete this.playerNames[peerId];

                if (this.network.isHost) {
                    this.ui.updateLobbyPlayers(this.playersInRoom, true, this.playerNames);
                    this.network.broadcast({
                        type: 'room_update',
                        players: this.playersInRoom,
                        names: this.playerNames
                    });
                    this.ui.showToast(`${peerId.substring(0, 8)}... が退出しました`);
                }
            }
        };

        this.network.onMessageReceived = (peerId, data) => {
            console.log('Received:', peerId, data.type);

            switch (data.type) {
                case 'request_name':
                    this.network.sendTo(peerId, { type: 'player_name', name: this.getMyName() });
                    break;

                case 'player_name':
                    if (this.network.isHost) {
                        this.playerNames[peerId] = data.name || 'プレイヤー';
                        this.ui.updateLobbyPlayers(this.playersInRoom, true, this.playerNames, this.network.myId);
                        this.network.broadcast({
                            type: 'room_update',
                            players: this.playersInRoom,
                            names: this.playerNames
                        });
                    }
                    break;

                case 'room_update':
                    this.playersInRoom = data.players;
                    this.playerNames = data.names || {};
                    this.ui.updateLobbyPlayers(this.playersInRoom, false, this.playerNames, this.network.hostId);
                    this.ui.showScreen('lobby');
                    this.ui.setStatus('参加しました。ホストの開始を待っています。');
                    break;

                case 'game_start':
                    this.handleGameStart(data);
                    break;

                case 'game_action':
                    if (this.network.isHost) {
                        this.processGameAction(data);
                    }
                    break;

                case 'state_update':
                    this.updateGameState(data.state, data.hand);
                    break;

                case 'game_over':
                    this.showGameResult(data.rankings);
                    break;

                case 'error':
                    this.ui.showToast(data.message);
                    break;
            }
        };
    }

    startGame() {
        console.log('Starting game...');
        this.lastRankCount = 0;
        this.logic.initDeck();
        this.logic.dealCards(this.playersInRoom);

        // ルール設定をUIから取得
        const rules = this.getRulesFromUI();
        this.logic.rules = rules;

        const themes = ['cyber', 'fantasy', 'crystal'];
        this.cardTheme = themes[Math.floor(Math.random() * themes.length)];

        this.playersInRoom.forEach(playerId => {
            const payload = {
                type: 'game_start',
                players: this.playersInRoom,
                names: this.playerNames,
                hand: this.logic.hands[playerId],
                rules: rules,
                theme: this.cardTheme
            };
            if (playerId === this.network.myId) {
                this.handleGameStart(payload);
            } else {
                this.network.sendTo(playerId, payload);
            }
        });
    }

    handleGameStart(data) {
        console.log('Game Started!', data);
        this.currentTurnPlayerId = data.players[0];
        this.logic.rules = data.rules || this.getRulesFromUI();
        this.playerNames = data.names || this.playerNames;
        this.cardTheme = data.theme;
        this.logic.players = data.players;
        this.logic.activePlayers = [...data.players];
        this.logic.hands[this.network.myId] = data.hand;

        this.ui.showScreen('game');
        this.ui.showOverlay('ゲーム開始！', 2000);

        this.ui.renderHand(data.hand);
        this.ui.renderField([]);
        this.ui.renderOpponents(data.players, this.network.myId, this.playerNames, {}, null, data.players);
        
        // タイムライン初期表示
        this.ui.updateTurnTimeline(data.players, 0, data.players, this.playerNames);
    }

    getRulesFromUI() {
        return {
            kakumei: document.getElementById('rule-kakumei')?.checked ?? true,
            yagiri: document.getElementById('rule-yagiri')?.checked ?? true,
            jback: document.getElementById('rule-jback')?.checked ?? true,
            shibari: document.getElementById('rule-shibari')?.checked ?? true,
            spe3: document.getElementById('rule-spe3')?.checked ?? false,
            miyako: document.getElementById('rule-miyako')?.checked ?? false
        };
    }

    // プレミアム要素: カード選択が変わるたびに呼ばれるリアルタイム・バリデーション
    onCardSelectionChanged() {
        const selectedEls = document.querySelectorAll('#player-hand .playing-card.selected');
        const isMyTurn = this.currentTurnPlayerId === this.network.myId;
        const amIActive = (this.logic.activePlayers || []).includes(this.network.myId);

        if (selectedEls.length === 0 || !isMyTurn || !amIActive) {
            this.ui.toggleFloatingPlayButton(false);
            return;
        }

        const indices = Array.from(selectedEls).map(el => parseInt(el.dataset.index));
        const myHand = this.logic.hands[this.network.myId] || [];
        const selectedCards = indices.map(i => myHand[i]);

        const check = this.logic.isValidPlay(this.network.myId, selectedCards);
        
        // カードが1枚以上選ばれていて自分のターンなら、ボタン自体は出す
        // ただし、出し方が有効な場合のみ「アクティブ（有効化）」にする
        this.ui.toggleFloatingPlayButton(true, check.success);
    }

    playSelectedCards() {
        const selectedEls = document.querySelectorAll('#player-hand .playing-card.selected');
        if (selectedEls.length === 0) return;

        const indices = Array.from(selectedEls).map(el => parseInt(el.dataset.index));
        const myHand = this.logic.hands[this.network.myId];
        const selectedCards = indices.map(i => myHand[i]);

        const check = this.logic.isValidPlay(this.network.myId, selectedCards);
        if (!check.success) {
            this.ui.showInvalidSelection(indices);
            return;
        }

        this.sendAction({
            action: 'play',
            cards: selectedCards,
            indices: indices
        });
    }

    handlePass() {
        this.sendAction({ action: 'pass' });
    }

    sendAction(payload) {
        payload.playerId = this.network.myId;
        payload.type = 'game_action';

        if (this.network.isHost) {
            this.processGameAction(payload);
        } else {
            this.network.sendTo(this.playersInRoom[0], payload);
        }
    }

    // ホスト専用：アクションの処理と状態の同報
    processGameAction(data) {
        const playerId = data.playerId;
        const currentTurnPlayer = this.logic.getCurrentPlayer();

        if (playerId !== currentTurnPlayer) {
            console.warn('Not your turn!', playerId, 'expected', currentTurnPlayer);
            return;
        }

        if (data.action === 'pass') {
            this.logic.processPass(playerId);
        } else if (data.action === 'play') {
            const result = this.logic.processPlay(playerId, data.cards, data.indices);
            if (!result.success) {
                if (playerId === this.network.myId) {
                    this.ui.showToast(result.message);
                } else {
                    this.network.sendTo(playerId, { type: 'error', message: result.message });
                }
                return;
            }

            // ゲーム終了チェック
            if (result.gameOver) {
                this.broadcastGameState();
                setTimeout(() => {
                    const rankings = this.logic.rankings;
                    this.showGameResult(rankings);
                    this.network.broadcast({ type: 'game_over', rankings: rankings });
                }, 1500);
                return;
            }
        }

        this.broadcastGameState();
    }

    broadcastGameState() {
        const handCounts = this.logic.getHandCounts();
        const state = {
            field: this.logic.field,
            currentTurnPlayer: this.logic.getCurrentPlayer(),
            isRevolution: this.logic.isRevolution,
            isJBack: this.logic.isJBack,
            suitBound: this.logic.currentSuitBound,
            activePlayers: this.logic.activePlayers,
            handCounts: handCounts,
            rankings: this.logic.rankings
        };

        this.playersInRoom.forEach(playerId => {
            const payload = {
                type: 'state_update',
                state: state,
                hand: this.logic.hands[playerId] || []
            };
            if (playerId === this.network.myId) {
                this.updateGameState(state, this.logic.hands[playerId] || []);
            } else {
                this.network.sendTo(playerId, payload);
            }
        });
    }

    updateGameState(state, hand = null) {
        this.currentTurnPlayerId = state.currentTurnPlayer;
        // ロジック状態の同期（ゲスト側でのバリデーションに必要）
        if (state.field !== undefined) this.logic.field = state.field;
        if (state.isRevolution !== undefined) this.logic.isRevolution = state.isRevolution;
        if (state.isJBack !== undefined) this.logic.isJBack = state.isJBack;
        if (state.suitBound !== undefined) this.logic.currentSuitBound = state.suitBound;
        if (state.activePlayers !== undefined) this.logic.activePlayers = state.activePlayers;

        this.ui.renderField(state.field);

        if (hand) {
            this.ui.renderHand(hand);
            this.logic.hands[this.network.myId] = hand;
            this.onCardSelectionChanged(); // 手札更新時もバリデーション
        }

        // 対戦相手の情報を更新
        this.ui.renderOpponents(
            this.playersInRoom,
            this.network.myId,
            this.playerNames,
            state.handCounts || {},
            state.currentTurnPlayer,
            state.activePlayers || []
        );

        // タイムライン更新
        const turnIdxInActive = state.activePlayers.indexOf(state.currentTurnPlayer);
        const turnIdxInAll = this.playersInRoom.indexOf(state.currentTurnPlayer);
        this.ui.updateTurnTimeline(this.playersInRoom, turnIdxInAll, state.activePlayers || [], this.playerNames);

        const isMyTurn = state.currentTurnPlayer === this.network.myId;
        const amIActive = (state.activePlayers || []).includes(this.network.myId);
        const controls = document.querySelector('.player-controls');

        if (isMyTurn && amIActive) {
            controls.style.display = 'flex';
            this.ui.showOverlay('YOUR TURN', 1200);
        } else {
            controls.style.display = 'none';
        }

        // バッジ更新
        const boundBadge = document.getElementById('current-suit-bound');
        if (boundBadge) {
            if (state.suitBound) {
                boundBadge.classList.remove('hidden');
                boundBadge.textContent = `しばり (${state.suitBound})`;
            } else {
                boundBadge.classList.add('hidden');
            }
        }
        const revBadge = document.getElementById('revolution-status');
        if (revBadge) {
            state.isRevolution ? revBadge.classList.remove('hidden') : revBadge.classList.add('hidden');
        }

        // 特殊効果演出
        if (state.isRevolution) {
            this.ui.setSpecialFX('revolution', true);
        } else if (state.isJBack) {
            this.ui.setSpecialFX('jback', true);
        } else {
            this.ui.setSpecialFX('', false);
        }

        // 上がり通知
        if (state.rankings && state.rankings.length > this.lastRankCount) {
            const latest = state.rankings[state.rankings.length - 1];
            const name = this.playerNames[latest.id] || latest.id;
            this.ui.showToast(`🏆 ${name} が ${latest.rank}！`);
            this.lastRankCount = state.rankings.length;
        }
    }

    showGameResult(rankings) {
        this.ui.showResultScreen(rankings, this.playerNames, this.network.isHost);
    }
}

// 起動
window.onload = () => {
    window.app = new App();
};
