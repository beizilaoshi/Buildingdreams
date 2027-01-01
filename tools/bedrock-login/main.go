// SPDX-License-Identifier: GPL-3.0-only
// Standalone Windows sign-in for LeviLauncher v1.1.0.
package main

import (
	"context"
	"fmt"
	"os"
	"runtime"
	"strings"
	"time"

	"github.com/liteldev/LeviLauncher/internal/apppath"
	"github.com/liteldev/LeviLauncher/internal/nativeinstall"
	"github.com/liteldev/LeviLauncher/internal/winhost"
)

func main() {
	// Keep the initial thread out of the worker and window thread pools.
	runtime.LockOSThread()
	result := make(chan string, 1)
	go func() { result <- login() }()
	if code := <-result; code != "" {
		fmt.Fprintln(os.Stderr, code)
		os.Exit(5)
	}
	fmt.Println(`{"signedIn":true}`)
}

func login() string {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	if !winhost.InteractiveDesktop() {
		return "ERR_NO_INTERACTIVE_DESKTOP"
	}
	host, err := winhost.New(winhost.Options{Title: "筑梦启动器 · 基岩版登录"})
	if err != nil {
		return "ERR_ACCOUNT_WINDOW"
	}
	defer host.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()
	dir := apppath.AccountsDir()
	_ = nativeinstall.RestoreSharedAccount(ctx, dir)
	err = nativeinstall.SignInSharedAccount(ctx, dir, host.HWND(), host.Dispatch)
	if err == nil {
		return ""
	}
	// Never return provider messages, identifiers or credentials to the launcher.
	msg := strings.ToLower(err.Error())
	switch {
	case strings.Contains(msg, "线程模式"), strings.Contains(msg, "thread mode"), strings.Contains(msg, "80010106"):
		return "ERR_ACCOUNT_THREAD"
	case strings.Contains(msg, "xboxlive.com"), strings.Contains(msg, "err_xbl"):
		return "ERR_ACCOUNT_XBOX"
	case strings.Contains(msg, "wam provider"):
		return "ERR_ACCOUNT_PROVIDER"
	default:
		return nativeinstall.AuthErrorCode(err)
	}
}
