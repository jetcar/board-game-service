#include <jni.h>
#include <string.h>
#include "quickjs.h"

static JSRuntime *g_rt = NULL;
static JSContext *g_ctx = NULL;

static void ensure_context(void) {
    if (g_ctx == NULL) {
        g_rt = JS_NewRuntime();
        g_ctx = JS_NewContext(g_rt);
    }
}

/*
 * Minimal bridge: evaluate JS source in the global scope and return the
 * completion value as a UTF-8 string. Exceptions are rethrown as Java
 * RuntimeException with the JS message.
 */
JNIEXPORT jstring JNICALL
Java_com_boardgame_app_js_QuickJs_nativeEval(JNIEnv *env, jobject thiz, jstring code) {
    ensure_context();
    if (code == NULL) {
        return NULL;
    }

    const char *src = (*env)->GetStringUTFChars(env, code, NULL);
    if (src == NULL) {
        return NULL;
    }

    JSValue result = JS_Eval(g_ctx, src, strlen(src), "<eval>", JS_EVAL_TYPE_GLOBAL);

    jstring out = NULL;
    if (JS_IsException(result)) {
        JSValue exc = JS_GetException(g_ctx);
        const char *msg = JS_ToCString(g_ctx, exc);
        jclass cls = (*env)->FindClass(env, "java/lang/RuntimeException");
        if (cls != NULL) {
            (*env)->ThrowNew(env, cls, msg ? msg : "JS error");
        }
        if (msg) JS_FreeCString(g_ctx, msg);
        JS_FreeValue(g_ctx, exc);
    } else {
        const char *res = JS_ToCString(g_ctx, result);
        out = (*env)->NewStringUTF(env, res ? res : "");
        if (res) JS_FreeCString(g_ctx, res);
    }

    JS_FreeValue(g_ctx, result);
    (*env)->ReleaseStringUTFChars(env, code, src);
    return out;
}
