declare module 'redis' {
  interface RedisClient {
    isReady: boolean;
    connect(): Promise<void>;
    quit(): Promise<string>;
    publish(channel: string, message: string): Promise<number>;
    pSubscribe(pattern: string, listener: (message: string, channel: string) => void): Promise<void>;
    on(event: string, listener: (error: Error) => void): this;
    get(key: string): Promise<string | null>;
    pExpire(key: string, milliseconds: number): Promise<boolean>;
    set(key: string, value: string, options: { NX: true; PX: number }): Promise<string | null>;
    incr(key: string): Promise<number>;
    eval(script: string, options: { keys: string[]; arguments: string[] }): Promise<unknown>;
  }
  export function createClient(options: { url: string }): RedisClient;
}
