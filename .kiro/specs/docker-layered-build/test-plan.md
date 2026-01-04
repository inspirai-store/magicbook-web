# Docker 镜像库叠加构建 - 小规模测试验证方案

## 测试目标

在 API 服务上验证镜像库叠加构建的核心概念，确保：
1. 分层构建功能正确性
2. 缓存机制有效性
3. 版本号兼容性
4. 性能改进效果

## 测试范围

### 阶段 1：基础功能验证（1-2天）

#### 1.1 创建测试用的层级 hash 脚本
```bash
# 创建简化版的 layer_hash.sh
./scripts/test_layer_hash.sh api base
./scripts/test_layer_hash.sh api deps  
./scripts/test_layer_hash.sh api build
```

#### 1.2 创建测试用的分层 Dockerfile
```dockerfile
# services/api/Dockerfile.layered（测试版本）
FROM golang:1.23-alpine AS base
RUN apk add --no-cache git ca-certificates tzdata
WORKDIR /build

FROM base AS deps
COPY services/api/go.mod services/api/go.sum ./
RUN go mod download

FROM deps AS builder
COPY services/api/ ./
RUN CGO_ENABLED=0 go build -ldflags="-s -w" -o api ./cmd/api

FROM alpine:3.19 AS runtime
RUN apk add --no-cache ca-certificates tzdata
ENV TZ=Asia/Shanghai
RUN adduser -D -g '' appuser
WORKDIR /app
COPY --from=builder /build/api /app/api
USER appuser
EXPOSE 8080
CMD ["/app/api"]
```

#### 1.3 创建测试构建脚本
```bash
# scripts/test_layered_build.sh
#!/bin/bash
# 简化版的分层构建脚本，仅用于概念验证
```

### 阶段 2：功能对比测试（1天）

#### 2.1 构建时间对比测试
```bash
# 测试脚本：scripts/test_build_comparison.sh

echo "=== 传统构建测试 ==="
time just build api test

echo "=== 分层构建测试（首次） ==="
time ./scripts/test_layered_build.sh api test

echo "=== 分层构建测试（无变更） ==="
time ./scripts/test_layered_build.sh api test

echo "=== 分层构建测试（代码变更） ==="
echo "// test change" >> services/api/cmd/api/main.go
time ./scripts/test_layered_build.sh api test
git checkout services/api/cmd/api/main.go
```

#### 2.2 镜像功能对比测试
```bash
# 对比两种构建方式生成的镜像
docker run --rm traditional-image:test /app/api --version
docker run --rm layered-image:test /app/api --version

# 对比镜像大小
docker images | grep api
```

### 阶段 3：版本号兼容性测试（半天）

#### 3.1 验证服务版本号机制
```bash
# 确保现有版本号机制正常工作
just service-tag api
cat .service-tags.json
cat .tags/api

# 验证分层构建使用相同的版本号
./scripts/test_layered_build.sh api test
# 检查最终镜像标签格式是否一致
```

#### 3.2 验证版本号递增
```bash
# 修改代码，验证版本号递增
echo "// version test" >> services/api/cmd/api/main.go
just service-tag api  # 应该递增
./scripts/test_layered_build.sh api test  # 应该使用新版本号
git checkout services/api/cmd/api/main.go
```

## 测试实施步骤

### 第一步：创建测试脚本（30分钟）

1. 创建 `scripts/test_layer_hash.sh`
2. 创建 `services/api/Dockerfile.layered`
3. 创建 `scripts/test_layered_build.sh`
4. 创建 `scripts/test_build_comparison.sh`

### 第二步：基础功能测试（1小时）

1. 测试层级 hash 计算是否正确
2. 测试分层 Dockerfile 是否能正常构建
3. 测试生成的镜像是否能正常运行

### 第三步：性能对比测试（1小时）

1. 记录传统构建的基准时间
2. 测试分层构建的首次构建时间
3. 测试分层构建的缓存构建时间
4. 测试分层构建的部分重建时间

### 第四步：兼容性验证（30分钟）

1. 验证最终镜像标签格式一致
2. 验证镜像功能完全相同
3. 验证版本号递增机制正常

## 预期测试结果

### 性能改进目标
- 首次构建：与传统构建时间相当（±10%）
- 无变更重建：时间减少 80-90%
- 代码变更重建：时间减少 60-70%
- 依赖变更重建：时间减少 40-50%

### 功能兼容性目标
- 最终镜像功能 100% 一致
- 镜像标签格式 100% 一致
- 版本号递增机制 100% 正常

## 测试成功标准

### 必须满足的条件
1. ✅ 分层构建生成的镜像能正常启动和运行
2. ✅ 最终镜像标签格式与传统构建完全一致
3. ✅ 服务版本号递增机制正常工作
4. ✅ 无变更重建时间减少至少 70%

### 可接受的妥协
1. 首次构建时间可以略有增加（<20%）
2. 镜像大小可以有微小差异（<5%）
3. 构建过程的日志格式可以不同

## 风险控制

### 测试环境隔离
- 使用独立的测试标签（如 `test-layered`）
- 不影响现有的构建流程
- 可以随时回退到传统构建

### 数据备份
- 备份现有的 `.service-tags.json`
- 备份现有的 Dockerfile
- 记录所有测试过程和结果

## 下一步计划

### 如果测试成功
1. 扩展到 H5 和 Admin 服务
2. 集成到正式的 Justfile 中
3. 实施完整的缓存管理功能

### 如果测试失败
1. 分析失败原因和改进方案
2. 调整设计方案
3. 重新进行小规模测试

## 测试时间安排

| 阶段 | 预计时间 | 主要任务 |
|------|----------|----------|
| 准备 | 30分钟 | 创建测试脚本和配置 |
| 基础测试 | 1小时 | 验证基础功能 |
| 性能测试 | 1小时 | 对比构建性能 |
| 兼容性测试 | 30分钟 | 验证兼容性 |
| 总结分析 | 30分钟 | 分析结果和制定下一步计划 |
| **总计** | **3.5小时** | **完整的概念验证** |

这个测试方案可以在半天内完成，风险很低，能够有效验证核心概念的可行性。