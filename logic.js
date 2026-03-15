// logic.js
// 大富豪のゲームロジック（カードシャッフル、強さ判定、上がり・順位管理）
class GameLogic {
    constructor() {
        this.deck = [];
        this.players = [];   // プレイヤーIDの配列（全員）
        this.activePlayers = []; // まだ上がっていないプレイヤー
        this.hands = {};     // peerId -> カードの配列
        this.field = [];     // 現在場に出ているカード
        this.turnIndex = 0;
        this.rankings = [];  // 上がった順に格納 [{id, rank}]
        this.lastPlayedBy = null; // 最後にカードを出したプレイヤー

        // ルール設定
        this.rules = {
            kakumei: true,
            yagiri: true,
            jback: true,
            shibari: true,
            spe3: false,
            miyako: false
        };

        // 状態
        this.isRevolution = false;
        this.isJBack = false;
        this.currentSuitBound = null;
        this.passCount = 0;
        this.gameOver = false;
    }

    // デッキ初期化（ジョーカー2枚含む54枚）
    initDeck() {
        this.deck = [];
        const suits = ['spades', 'hearts', 'diamonds', 'clubs'];
        for (let s of suits) {
            for (let n = 1; n <= 13; n++) {
                this.deck.push({ suit: s, number: n });
            }
        }
        this.deck.push({ suit: 'joker', number: 0 });
        this.deck.push({ suit: 'joker', number: 1 });

        // Fisher-Yatesシャッフル
        for (let i = this.deck.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]];
        }
    }

    // カード強さの計算（3が最弱=1、2が最強=13、ジョーカーは14）
    getCardStrength(card) {
        if (card.suit === 'joker') return 14;

        let str = card.number;
        if (str === 1) str = 12;      // A
        else if (str === 2) str = 13; // 2
        else str = str - 2;           // 3→1, 4→2 ...

        // 革命またはJバック中はジョーカー以外逆転
        if (this.isRevolution !== this.isJBack) {
            // XOR: 革命だけ or Jバックだけ → 逆転。両方 → 打ち消し
            str = 14 - str;
        }
        return str;
    }

    // プレイヤーへのカード配布
    dealCards(playerIds) {
        this.players = [...playerIds];
        this.activePlayers = [...playerIds];
        this.hands = {};
        this.rankings = [];
        this.gameOver = false;
        this.isRevolution = false;
        this.isJBack = false;
        this.currentSuitBound = null;
        this.passCount = 0;
        this.field = [];
        this.turnIndex = 0;
        this.lastPlayedBy = null;

        playerIds.forEach(id => this.hands[id] = []);

        let pidx = 0;
        while (this.deck.length > 0) {
            this.hands[playerIds[pidx]].push(this.deck.pop());
            pidx = (pidx + 1) % playerIds.length;
        }

        // 手札を強さ順にソート
        playerIds.forEach(id => {
            this.hands[id].sort((a, b) => this.getCardStrength(a) - this.getCardStrength(b));
        });
    }

    // 現在のターンのプレイヤーを取得
    getCurrentPlayer() {
        return this.activePlayers[this.turnIndex % this.activePlayers.length];
    }

    // 次のターンへ
    nextTurn() {
        if (this.activePlayers.length <= 1) {
            this.finishGame();
            return;
        }
        this.turnIndex = (this.turnIndex + 1) % this.activePlayers.length;
    }

    // パス処理
    processPass(playerId) {
        this.passCount++;
        // アクティブ全員（最後に出した人以外）がパスしたら場が流れる
        if (this.passCount >= this.activePlayers.length - 1) {
            this.clearField();
            // 最後にカードを出した人のターンにする
            if (this.lastPlayedBy) {
                const idx = this.activePlayers.indexOf(this.lastPlayedBy);
                if (idx !== -1) {
                    this.turnIndex = idx;
                }
            }
        } else {
            this.nextTurn();
        }
    }

    // 場が流れる処理
    clearField() {
        this.field = [];
        this.currentSuitBound = null;
        this.passCount = 0;
        if (this.isJBack) {
            this.isJBack = false;
        }
    }

    // カードの妥当性チェックのみを行う（状態は変更しない）
    isValidPlay(playerId, cards) {
        // カードリストのクリーニング（undefinedなどを除外）
        cards = (cards || []).filter(c => c);
        if (cards.length === 0) return { success: false, message: 'カードが選択されていません' };

        // 同じ数字チェック（ジョーカーは任意の数字として扱える）
        const nonJokerCards = cards.filter(c => c && c.suit !== 'joker');
        if (nonJokerCards.length > 0) {
            const baseNumber = nonJokerCards[0].number;
            const isSameNumber = nonJokerCards.every(c => c.number === baseNumber);
            if (!isSameNumber) {
                return { success: false, message: '同じ数字のカードを出してください' };
            }
        }

        // 場のカードとの比較
        if (this.field.length > 0) {
            const fieldIsJokerSingle = this.field.length === 1 && this.field[0].suit === 'joker';

            // スペ3返し判定
            const isSpe3Return = this.rules.spe3 && fieldIsJokerSingle &&
                cards.length === 1 && cards[0].suit === 'spades' && cards[0].number === 3;

            if (!isSpe3Return) {
                // 枚数チェック
                if (cards.length !== this.field.length) {
                    return { success: false, message: `${this.field.length}枚出しの場です` };
                }

                // 強さの比較（非ジョーカーカードの強さで判定）
                const fieldCard = this.field.find(c => c.suit !== 'joker') || this.field[0];
                const playCard = nonJokerCards[0] || cards[0];
                const fieldStrength = this.getCardStrength(fieldCard);
                const playStrength = this.getCardStrength(playCard);

                if (playStrength <= fieldStrength) {
                    return { success: false, message: '場より強いカードを出してください' };
                }

                // しばりの判定
                if (this.rules.shibari && cards.length === 1 && cards[0].suit !== 'joker') {
                    if (this.currentSuitBound && cards[0].suit !== this.currentSuitBound) {
                        return { success: false, message: 'マークしばり中です' };
                    }
                }
            }
        }
        return { success: true };
    }

    // カード提出処理
    processPlay(playerId, cards, indices) {
        const check = this.isValidPlay(playerId, cards);
        if (!check.success) return check;

        // しばり発生判定（isValidPlayではチェックのみだが、ここでは実際にしばりをかける）
        if (this.rules.shibari && cards.length === 1 && cards[0].suit !== 'joker' && this.field.length === 1) {
            if (this.field[0].suit !== 'joker' && cards[0].suit === this.field[0].suit) {
                this.currentSuitBound = cards[0].suit;
            }
        }

        // 手札から削除
        const sortedIndices = [...indices].sort((a, b) => b - a);
        sortedIndices.forEach(idx => {
            if (this.hands[playerId][idx]) {
                this.hands[playerId].splice(idx, 1);
            }
        });

        // 場を更新
        this.field = cards;
        this.passCount = 0;
        this.lastPlayedBy = playerId;

        // 特殊ルールチェック
        const shouldClearField = this.checkSpecialRules(cards);

        // ...上がり判定などは続く

        // 上がり判定
        if (this.hands[playerId].length === 0) {
            const rankNames = ['大富豪', '富豪', '平民', '貧民', '大貧民'];
            const rankIndex = this.rankings.length;
            const rankName = rankNames[rankIndex] || `${rankIndex + 1}位`;
            this.rankings.push({ id: playerId, rank: rankName, position: rankIndex + 1 });

            // アクティブプレイヤーから除外
            const activeIdx = this.activePlayers.indexOf(playerId);
            if (activeIdx !== -1) {
                this.activePlayers.splice(activeIdx, 1);
                // ターンインデックスを調整
                if (this.turnIndex >= this.activePlayers.length) {
                    this.turnIndex = 0;
                } else if (activeIdx < this.turnIndex) {
                    this.turnIndex--;
                }
            }

            // 残り1人以下ならゲーム終了
            if (this.activePlayers.length <= 1) {
                if (this.activePlayers.length === 1) {
                    const lastPlayer = this.activePlayers[0];
                    const lastRankName = rankNames[this.rankings.length] || `${this.rankings.length + 1}位`;
                    this.rankings.push({ id: lastPlayer, rank: lastRankName, position: this.rankings.length + 1 });
                }
                this.gameOver = true;
                return { success: true, finished: true, gameOver: true, rankings: this.rankings };
            }

            // 場を流す（上がった人が最後に出したので）
            if (shouldClearField) {
                this.clearField();
            } else {
                this.clearField();
            }

            return { success: true, finished: true, gameOver: false };
        }

        if (shouldClearField) {
            this.clearField();
            // 8切りやスペ3返し: 出した人がもう一度
            // turnIndexは変えない（currentPlayerのままにする）
        } else {
            this.nextTurn();
        }

        return { success: true, finished: false, gameOver: false };
    }

    // 特殊ルールのチェック
    checkSpecialRules(cards) {
        let flowField = false;

        // 8切り
        if (this.rules.yagiri && cards.some(c => c.number === 8)) {
            flowField = true;
        }

        // スペ3返し
        if (this.rules.spe3 && cards.length === 1 && cards[0].suit === 'spades' && cards[0].number === 3) {
            flowField = true;
        }

        // 革命（4枚以上）
        if (this.rules.kakumei && cards.length >= 4) {
            this.isRevolution = !this.isRevolution;
        }

        // Jバック
        if (this.rules.jback && cards.some(c => c.number === 11)) {
            this.isJBack = true;
        }

        return flowField;
    }

    // ゲーム終了処理
    finishGame() {
        this.gameOver = true;
    }

    // 各プレイヤーの手札枚数を取得
    getHandCounts() {
        const counts = {};
        for (const id of this.players) {
            counts[id] = this.hands[id] ? this.hands[id].length : 0;
        }
        return counts;
    }
}
window.GameLogic = GameLogic;
