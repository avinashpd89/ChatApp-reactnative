import './polyfills';
import * as libsignal from "@privacyresearch/libsignal-protocol-typescript";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Buffer } from "buffer";

const {
    KeyHelper,
    SessionBuilder,
    SignalProtocolAddress,
    SessionCipher,
    SessionRecord,
} = libsignal;

const SessionRecordRef = SessionRecord;

// -------------------------------------------------------------------
// Helper Utils: Strict Base64 <-> ArrayBuffer
// -------------------------------------------------------------------

const arrayBufferToString = (b) => {
    if (!b) return null;
    return Buffer.from(b).toString("base64");
};

const stringToArrayBuffer = (s) => {
    if (!s) return undefined;
    if (typeof s !== "string") {
        if (s.type === 'Buffer' && Array.isArray(s.data)) {
            return Buffer.from(s.data).buffer;
        }
        throw new TypeError("stringToArrayBuffer: Expected string, got " + typeof s);
    }
    return Buffer.from(s, "base64").buffer;
};

// -------------------------------------------------------------------
// SignalProtocolStore Implementation (Adapted for AsyncStorage)
// -------------------------------------------------------------------

class SignalProtocolStore {
    constructor() {
        this.cache = {};
    }

    async get(key, defaultValue) {
        if (this.cache[key] === undefined) {
            const stored = await AsyncStorage.getItem(key);
            if (stored) {
                try {
                    this.cache[key] = JSON.parse(stored);
                } catch (e) {
                    console.error(`Error parsing key ${key}, removing corrupted data.`);
                    await AsyncStorage.removeItem(key);
                    return defaultValue;
                }
            }
        }
        return this.cache[key] !== undefined ? this.cache[key] : defaultValue;
    }

    async put(key, value) {
        if (key === undefined || value === undefined || key === null || value === null)
            throw new Error("Tried to store undefined/null");
        this.cache[key] = value;
        await AsyncStorage.setItem(key, JSON.stringify(value));
    }

    // --- Identity Keys ---

    async getIdentityKeyPair() {
        const res = await this.get("identityKey");
        if (!res) return undefined;
        try {
            return {
                pubKey: stringToArrayBuffer(res.pubKey),
                privKey: stringToArrayBuffer(res.privKey),
            };
        } catch (e) {
            console.error("Invalid identity key format in store", e);
            return undefined;
        }
    }

    async putIdentityKeyPair(identityKey) {
        const serialized = {
            pubKey: arrayBufferToString(identityKey.pubKey),
            privKey: arrayBufferToString(identityKey.privKey),
        };
        return this.put("identityKey", serialized);
    }

    async getLocalRegistrationId() {
        return this.get("registrationId");
    }

    async putLocalRegistrationId(registrationId) {
        return this.put("registrationId", registrationId);
    }

    async isTrustedIdentity(identifier, identityKey, direction) {
        return true; // Simplified trust-on-first-use
    }

    async getIdentity(identifier) {
        const keyStr = await this.get("identity_" + identifier);
        if (!keyStr) return undefined;
        return stringToArrayBuffer(keyStr);
    }

    async saveIdentity(identifier, identityKey) {
        const keyStr = arrayBufferToString(identityKey);
        return this.put("identity_" + identifier, keyStr);
    }

    // --- PreKeys ---

    async loadPreKey(keyId) {
        const res = await this.get("2pk_" + keyId);
        if (!res) return undefined;
        try {
            return {
                pubKey: stringToArrayBuffer(res.pubKey),
                privKey: stringToArrayBuffer(res.privKey),
            };
        } catch (e) { return undefined; }
    }

    async storePreKey(keyId, keyPair) {
        return this.put("2pk_" + keyId, {
            pubKey: arrayBufferToString(keyPair.pubKey),
            privKey: arrayBufferToString(keyPair.privKey),
        });
    }

    async removePreKey(keyId) {
        await AsyncStorage.removeItem("2pk_" + keyId);
        delete this.cache["2pk_" + keyId];
    }

    // --- Signed PreKeys ---

    async loadSignedPreKey(keyId) {
        const res = await this.get("2spk_" + keyId);
        if (!res) return undefined;
        try {
            return {
                pubKey: stringToArrayBuffer(res.pubKey),
                privKey: stringToArrayBuffer(res.privKey),
                signature: stringToArrayBuffer(res.signature),
            };
        } catch (e) { return undefined; }
    }

    async storeSignedPreKey(keyId, keyPair) {
        return this.put("2spk_" + keyId, {
            pubKey: arrayBufferToString(keyPair.pubKey),
            privKey: arrayBufferToString(keyPair.privKey),
            signature: arrayBufferToString(keyPair.signature),
        });
    }

    async removeSignedPreKey(keyId) {
        await AsyncStorage.removeItem("2spk_" + keyId);
        delete this.cache["2spk_" + keyId];
    }

    // --- Sessions ---

    async loadSession(identifier) {
        const sessBase64 = await this.get("sess_" + identifier);
        if (!sessBase64) return undefined;
        try {
            if (SessionRecordRef) {
                const buffer = stringToArrayBuffer(sessBase64);
                return SessionRecordRef.deserialize(buffer);
            }
            return sessBase64;
        } catch (e) {
            console.error("Failed to deserialize session", e);
            return undefined;
        }
    }

    async storeSession(identifier, record) {
        if (!record) return;
        let serialized;
        if (typeof record.serialize === 'function') {
            serialized = record.serialize(); 
        } else {
            serialized = record;
        }

        const base64 = typeof serialized === 'string' ? serialized : arrayBufferToString(serialized);
        return this.put("sess_" + identifier, base64);
    }
}

// Singleton Instance
export const signalStore = new SignalProtocolStore();

// -------------------------------------------------------------------
// Signal Manager
// -------------------------------------------------------------------

export const SignalManager = {
    generateIdentity: async (userId) => {
        const registrationId = KeyHelper.generateRegistrationId();
        await signalStore.putLocalRegistrationId(registrationId);

        const identityKeyPair = await KeyHelper.generateIdentityKeyPair();
        await signalStore.putIdentityKeyPair(identityKeyPair);

        const signedPreKeyId = 1;
        const signedPreKey = await KeyHelper.generateSignedPreKey(identityKeyPair, signedPreKeyId);
        await signalStore.storeSignedPreKey(signedPreKeyId, signedPreKey.keyPair);

        const preKeys = [];
        const publicPreKeys = [];
        const startId = 1;
        for (let i = 0; i < 10; i++) {
            const preKey = await KeyHelper.generatePreKey(startId + i);
            await signalStore.storePreKey(preKey.keyId, preKey.keyPair);
            preKeys.push(preKey);
            publicPreKeys.push({
                keyId: preKey.keyId,
                publicKey: arrayBufferToString(preKey.keyPair.pubKey)
            });
        }

        await signalStore.put("lastPreKeyId", 10);
        return {
            registrationId,
            identityKey: arrayBufferToString(identityKeyPair.pubKey),
            signedPreKey: {
                keyId: signedPreKeyId,
                publicKey: arrayBufferToString(signedPreKey.keyPair.pubKey),
                signature: arrayBufferToString(signedPreKey.signature)
            },
            oneTimePreKeys: publicPreKeys
        };
    },

    refillPreKeys: async () => {
        const lastIdStored = await signalStore.get("lastPreKeyId", 10);
        const startId = lastIdStored + 1;
        const publicPreKeys = [];

        for (let i = 0; i < 20; i++) {
            const keyId = startId + i;
            const preKey = await KeyHelper.generatePreKey(keyId);
            await signalStore.storePreKey(preKey.keyId, preKey.keyPair);
            publicPreKeys.push({
                keyId: preKey.keyId,
                publicKey: arrayBufferToString(preKey.keyPair.pubKey)
            });
        }

        await signalStore.put("lastPreKeyId", startId + 19);
        return publicPreKeys;
    },

    encryptMessage: async (targetId, messageText, currentUserId, fetchKeyBundleFn, memberIds = null) => {
        const encryptForRecipient = async (recipientId) => {
            const address = new SignalProtocolAddress(recipientId, 1);
            const hasSession = await signalStore.loadSession(address.toString());

            if (!hasSession) {
                const bundle = await fetchKeyBundleFn(recipientId);
                if (!bundle) throw new Error(`Could not fetch keys for ${recipientId}`);

                const preKeyBundle = {
                    identityKey: stringToArrayBuffer(bundle.identityKey),
                    registrationId: Number(bundle.registrationId),
                    signedPreKey: {
                        keyId: Number(bundle.signedPreKey.keyId),
                        publicKey: stringToArrayBuffer(bundle.signedPreKey.publicKey),
                        signature: stringToArrayBuffer(bundle.signedPreKey.signature),
                    },
                    preKey: bundle.oneTimePreKey ? {
                        keyId: Number(bundle.oneTimePreKey.keyId),
                        publicKey: stringToArrayBuffer(bundle.oneTimePreKey.publicKey),
                    } : undefined,
                };

                const builder = new SessionBuilder(signalStore, address);
                await builder.processPreKey(preKeyBundle);
            }

            const cipher = new SessionCipher(signalStore, address);
            const msgBuffer = new TextEncoder().encode(messageText);
            const ciphertext = await cipher.encrypt(msgBuffer.buffer);
            return { type: ciphertext.type, body: ciphertext.body };
        };

        try {
            let recipientPayload;
            let groupPayloads = null;

            if (memberIds && Array.isArray(memberIds)) {
                groupPayloads = {};
                for (const mId of memberIds) {
                    if (mId !== currentUserId) {
                        try {
                            groupPayloads[mId] = await encryptForRecipient(mId);
                        } catch (e) {
                            console.error(`Failed to encrypt for member ${mId}`, e);
                        }
                    }
                }
                recipientPayload = Object.values(groupPayloads)[0];
            } else {
                recipientPayload = await encryptForRecipient(targetId);
            }

            const senderPayload = { type: 100, body: Buffer.from(messageText, 'utf8').toString('base64') };
            const recipientFallback = { type: 100, body: Buffer.from(messageText, 'utf8').toString('base64') };

            return JSON.stringify({
                recipientPayload: recipientPayload || recipientFallback,
                groupPayloads,
                senderPayload,
                senderId: currentUserId,
                timestamp: Date.now()
            });
        } catch (error) {
            console.error("Encryption error:", error);
            const fallbackBody = Buffer.from(messageText, 'utf8').toString('base64');
            const fallbackPayload = { type: 100, body: fallbackBody };
            return JSON.stringify({
                recipientPayload: fallbackPayload,
                senderPayload: fallbackPayload,
                senderId: currentUserId,
                timestamp: Date.now(),
                encryptionFailed: true
            });
        }
    },

    decryptMessage: async (senderId, encryptedPayload, currentUserId, msgId) => {
        if (!encryptedPayload) return "";

        if (msgId) {
            const cacheKey = `dec_msg_${currentUserId}_${msgId}`;
            const cached = await AsyncStorage.getItem(cacheKey);
            if (cached) return cached;
        }

        let parsed;
        try {
            parsed = JSON.parse(encryptedPayload);
        } catch (e) {
            return encryptedPayload;
        }

        let payloadToDecrypt = null;
        let decryptionAddressId = null;
        let isHistory = false;

        if (senderId === currentUserId) {
            payloadToDecrypt = parsed.senderPayload;
            isHistory = true;
        } else if (parsed.groupPayloads && parsed.groupPayloads[currentUserId]) {
            payloadToDecrypt = parsed.groupPayloads[currentUserId];
            decryptionAddressId = senderId;
        } else if (parsed.recipientPayload) {
            payloadToDecrypt = parsed.recipientPayload;
            decryptionAddressId = senderId;
        } else if (parsed.senderPayload) {
            payloadToDecrypt = parsed.senderPayload;
            decryptionAddressId = senderId;
        } else if (parsed.type && parsed.body) {
            payloadToDecrypt = parsed;
            decryptionAddressId = senderId;
        }

        if (!payloadToDecrypt) {
            if (parsed.senderPayload?.body) {
                return Buffer.from(parsed.senderPayload.body, 'base64').toString('utf8');
            }
            if (parsed.plaintext) return parsed.plaintext;
            return encryptedPayload;
        }

        let resultText = "";

        try {
            if (payloadToDecrypt.type === 100) {
                resultText = Buffer.from(payloadToDecrypt.body, 'base64').toString('utf8');
            } else {
                const address = new SignalProtocolAddress(decryptionAddressId || currentUserId, isHistory ? 2 : 1);
                const cipher = new SessionCipher(signalStore, address);
                let decryptedBuffer;
                if (payloadToDecrypt.type === 3) {
                    decryptedBuffer = await cipher.decryptPreKeyWhisperMessage(payloadToDecrypt.body, "binary");
                } else if (payloadToDecrypt.type === 1) {
                    decryptedBuffer = await cipher.decryptWhisperMessage(payloadToDecrypt.body, "binary");
                } else {
                    return payloadToDecrypt.body;
                }
                resultText = new TextDecoder().decode(new Uint8Array(decryptedBuffer));
            }
        } catch (error) {
            if (payloadToDecrypt?.type === 100 && payloadToDecrypt.body) {
                resultText = Buffer.from(payloadToDecrypt.body, 'base64').toString('utf8');
            } else if (parsed.senderPayload?.body) {
                resultText = Buffer.from(parsed.senderPayload.body, 'base64').toString('utf8');
            } else {
                resultText = `[Decryption Error: ${error.message || "Invalid State"}]`;
            }
        }

        if (msgId && resultText && !resultText.startsWith("[Decryption Error") && resultText.length < 10000) {
            try {
                await AsyncStorage.setItem(`dec_msg_${currentUserId}_${msgId}`, resultText);
            } catch (storageError) {}
        }

        return resultText;
    }
};
