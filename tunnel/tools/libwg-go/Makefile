# SPDX-License-Identifier: Apache-2.0
#
# Copyright © 2017-2023 WireGuard LLC. All Rights Reserved.

BUILDDIR ?= $(CURDIR)/build
DESTDIR ?= $(CURDIR)/out

NDK_GO_ARCH_MAP_x86 := 386
NDK_GO_ARCH_MAP_x86_64 := amd64
NDK_GO_ARCH_MAP_arm := arm
NDK_GO_ARCH_MAP_arm64 := arm64
NDK_GO_ARCH_MAP_mips := mipsx
NDK_GO_ARCH_MAP_mips64 := mips64x

comma := ,
CLANG_FLAGS := --target=$(TARGET) --sysroot=$(SYSROOT)
export CGO_CFLAGS := $(CLANG_FLAGS) $(subst -mthumb,-marm,$(CFLAGS))
ifeq ($(ANDROID_ARCH_NAME),arm)
    export GOARM := 7
    export CGO_LDFLAGS := -mthumb $(patsubst -Wl$(comma)--build-id=%,-Wl$(comma)--build-id=none,$(LDFLAGS)) -Wl,-soname=libwg-go.so
    export CC := $(CC) $(CLANG_FLAGS) -mthumb
else
    export CGO_LDFLAGS := $(patsubst -Wl$(comma)--build-id=%,-Wl$(comma)--build-id=none,$(LDFLAGS)) -Wl,-soname=libwg-go.so
    export CC := $(CC) $(CLANG_FLAGS)
endif
export GOARCH := $(NDK_GO_ARCH_MAP_$(ANDROID_ARCH_NAME))
export GOOS := android
export CGO_ENABLED := 1
export CXX := $(CC)

# ---- Detección de plataforma (Windows / Unix) ----
ifeq ($(OS),Windows_NT)
    IS_WINDOWS := 1
    MKDIR_P := mkdir
    GO_PLATFORM := windows-amd64
    USE_PREINSTALLED_GO := 1
    export PATH := C:/Program Files/Go/bin;$(PATH)
else
    IS_WINDOWS := 0
    MKDIR_P := mkdir -p
    GO_PLATFORM := $(shell uname -s | tr '[:upper:]' '[:lower:]')-$(NDK_GO_ARCH_MAP_$(shell uname -m))
    USE_PREINSTALLED_GO := 0
endif

# GNU make ignora las asignaciones normales sobre variables que llegan por la
# línea de comandos (CMake invoca make con CC=...), así que el `export CC` de
# arriba no surtía efecto en Unix y Go llamaba a clang sin --target/--sysroot
# (el enlazado fallaba con 'unable to find library -llog'). `override` fuerza
# la asignación. En Windows se mantiene el comportamiento actual.
ifeq ($(IS_WINDOWS),0)
ifeq ($(ANDROID_ARCH_NAME),arm)
    override export CC := $(CC) $(CLANG_FLAGS) -mthumb
else
    override export CC := $(CC) $(CLANG_FLAGS)
endif
endif

GO_VERSION := 1.24.2
GO_TARBALL := go$(GO_VERSION).$(GO_PLATFORM).tar.gz
GO_HASH_darwin-amd64 := 238d9c065d09ff6af229d2e3b8b5e85e688318d69f4006fb85a96e41c216ea83
GO_HASH_darwin-arm64 := b70f8b3c5b4ccb0ad4ffa5ee91cd38075df20fdbd953a1daedd47f50fbcff47a
GO_HASH_linux-amd64 := 68097bd680839cbc9d464a0edce4f7c333975e27a90246890e9f1078c7e702ad

default: $(DESTDIR)/libwg-go.so

ifeq ($(USE_PREINSTALLED_GO),1)
# ---- Windows: usar Go ya instalado en el sistema ----
$(DESTDIR)/libwg-go.so: go.mod
	$(MKDIR_P) "$(DESTDIR)"
	go build -tags linux -ldflags="-X github.com/amnezia-vpn/amneziawg-go/ipc.socketDirectory=/data/data/$(ANDROID_PACKAGE_NAME)/cache/amneziawg -buildid=" -v -trimpath -buildvcs=false -o "$@" -buildmode c-shared
else
# ---- Unix: flujo original de descarga + parche ----
$(GRADLE_USER_HOME)/caches/golang/$(GO_TARBALL):
	$(MKDIR_P) "$(dir $@)"
	flock "$@.lock" -c ' \
	[ -f "$@" ] && exit 0; \
	curl -o "$@.tmp" "https://dl.google.com/go/$(GO_TARBALL)" && \
	echo "$(GO_HASH_$(GO_PLATFORM))  $@.tmp" | sha256sum -c && \
	mv "$@.tmp" "$@"'

$(BUILDDIR)/go-$(GO_VERSION)/.prepared: $(GRADLE_USER_HOME)/caches/golang/$(GO_TARBALL)
	$(MKDIR_P) "$(dir $@)"
	flock "$@.lock" -c ' \
	[ -f "$@" ] && exit 0; \
	tar -C "$(dir $@)" --strip-components=1 -xzf "$^" && \
	patch -p1 -f -N -r- -d "$(dir $@)" < goruntime-boottime-over-monotonic.diff && \
	touch "$@"'

$(DESTDIR)/libwg-go.so: export PATH := $(BUILDDIR)/go-$(GO_VERSION)/bin/:$(PATH)
$(DESTDIR)/libwg-go.so: $(BUILDDIR)/go-$(GO_VERSION)/.prepared go.mod
	go build -tags linux -ldflags="-X github.com/amnezia-vpn/amneziawg-go/ipc.socketDirectory=/data/data/$(ANDROID_PACKAGE_NAME)/cache/amneziawg -buildid=" -v -trimpath -buildvcs=false -o "$@" -buildmode c-shared
endif

.DELETE_ON_ERROR: