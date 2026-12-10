cmake_minimum_required(VERSION 3.18)
project(boardgame_quickjs LANGUAGES C)

set(CMAKE_C_STANDARD 11)
set(CMAKE_C_STANDARD_REQUIRED ON)
set(CMAKE_C_EXTENSIONS ON)

add_library(quickjs SHARED
    quickjs_bridge.c
    quickjs/quickjs.c
    quickjs/dtoa.c
    quickjs/libregexp.c
    quickjs/libunicode.c
)

target_include_directories(quickjs PRIVATE quickjs)
target_compile_definitions(quickjs PRIVATE QUICKJS_NG_BUILD)
# Vendored C sources: silence warnings to avoid clang treating them as errors.
target_compile_options(quickjs PRIVATE -w)

find_library(log-lib log)
target_link_libraries(quickjs ${log-lib})
