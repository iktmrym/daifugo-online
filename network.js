// network.js
// PeerJSを利用したP2P通信を管理するクラス

// 自前PeerJSサーバー設定
const PEER_SERVER_CONFIG = {
    host: 'my-peerjs-server-strs.onrender.com',
    port: 443,
    path: '/',
    secure: true
};

class GameManagerNetwork {
    constructor() {
        this.peer = null;
        this.connections = [];
        this.myId = null;
        this.hostId = null;
        this.isHost = false;

        // イベントコールバック
        this.onIdResolved = null;
        this.onPlayerJoined = null;
        this.onMessageReceived = null;
        this.onPlayerDisconnected = null;
    }

    // ホストとして初期化
    initHost() {
        this.isHost = true;
        try {
            this.peer = new Peer(undefined, PEER_SERVER_CONFIG);

            this.peer.on('open', (id) => {
                console.log('My peer ID is: ' + id);
                this.myId = id;
                if (this.onIdResolved) this.onIdResolved(id);
            });

            this.peer.on('connection', (conn) => {
                this.setupConnection(conn);
            });

            this.peer.on('error', (err) => {
                console.error('PeerJS error:', err);
                if (this.onMessageReceived) {
                    this.onMessageReceived('system', { type: 'error', message: '通信エラー: ' + err.type });
                }
            });

            this.peer.on('disconnected', () => {
                console.warn('Disconnected from PeerJS server, attempting reconnect...');
                if (!this.peer.destroyed) {
                    this.peer.reconnect();
                }
            });
        } catch (error) {
            console.error('PeerJS initialization failed:', error);
            if (this.onMessageReceived) {
                this.onMessageReceived('system', { type: 'error', message: 'PeerJSの初期化に失敗しました。' });
            }
        }
    }

    // ゲストとして初期化
    initGuest(hostId) {
        this.isHost = false;
        this.hostId = hostId;
        try {
            this.peer = new Peer(undefined, PEER_SERVER_CONFIG);

            this.peer.on('open', (id) => {
                this.myId = id;
                console.log('Connecting to host: ' + hostId);
                const conn = this.peer.connect(hostId, { reliable: true });
                this.setupConnection(conn);
            });

            this.peer.on('error', (err) => {
                console.error('PeerJS guest error:', err);
                if (this.onMessageReceived) {
                    let msg;
                    if (err.type === 'peer-unavailable') {
                        msg = '❌ 部屋が見つかりませんでした。\n部屋IDが正しいか確認してください。\nまたはホストがまだ準備中の可能性があります。';
                    } else if (err.type === 'network') {
                        msg = '❌ ネットワークエラーです。インターネット接続を確認してください。';
                    } else {
                        msg = '❌ 接続エラー: ' + err.type;
                    }
                    this.onMessageReceived('system', { type: 'error', message: msg });
                }
            });

            this.peer.on('disconnected', () => {
                console.warn('Guest disconnected from server');
                if (!this.peer.destroyed) {
                    this.peer.reconnect();
                }
            });
        } catch (error) {
            console.error('PeerJS guest init failed:', error);
            if (this.onMessageReceived) {
                this.onMessageReceived('system', { type: 'error', message: '接続の初期化に失敗しました。' });
            }
        }
    }

    setupConnection(conn) {
        const handleOpen = () => {
            // 重複チェック
            if (!this.connections.find(c => c.peer === conn.peer)) {
                this.connections.push(conn);
                if (this.onPlayerJoined) this.onPlayerJoined(conn.peer);
            }
        };

        if (conn.open) {
            handleOpen();
        } else {
            conn.on('open', handleOpen);
        }

        conn.on('data', (data) => {
            if (this.onMessageReceived) this.onMessageReceived(conn.peer, data);
        });

        conn.on('close', () => {
            const peerId = conn.peer;
            this.connections = this.connections.filter(c => c.peer !== peerId);
            console.log('Connection closed:', peerId);
            if (this.onPlayerDisconnected) this.onPlayerDisconnected(peerId);
        });

        conn.on('error', (err) => {
            console.error('Connection error with', conn.peer, err);
        });
    }

    // 全員にメッセージ送信
    broadcast(data) {
        this.connections.forEach(conn => {
            try {
                if (conn.open) conn.send(data);
            } catch (e) {
                console.error('Broadcast error to', conn.peer, e);
            }
        });
    }

    // 特定のピアに送信
    sendTo(peerId, data) {
        const conn = this.connections.find(c => c.peer === peerId);
        if (conn && conn.open) {
            try {
                conn.send(data);
            } catch (e) {
                console.error('SendTo error:', peerId, e);
            }
        }
    }
}
window.GameManagerNetwork = GameManagerNetwork;
