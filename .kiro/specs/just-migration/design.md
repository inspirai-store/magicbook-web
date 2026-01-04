# 设计文档：Just 项目管理迁移

## 概述

本设计文档描述了如何将现有的 Makefile 项目管理系统迁移到 `just` 命令运行器。迁移的核心目标是提供更简洁的语法、更好的跨平台兼容性，以及基于内容 hash 的智能版本管理系统。

设计采用模块化方法，将复杂的版本计算逻辑封装在独立的 shell 脚本中，而 Justfile 仅负责流程编排。这种设计使得脚本可以在本地开发和 CI/CD 环境中复用，并为未来迁移到 Bazel 等构建系统预留了空间。

## 架构

### 整体架构

系统采用三层架构：

1. **命令层（Justfile）**：提供用户友好的命令接口，负责流程编排
2. **脚本层（scripts/）**：实现具体的业务逻辑（版本计算、构建、部署）
3. **数据层（.service-tags.json、.tags/）**：存储版本状态和构建产物

```
┌─────────────────────────────────────────┐
│          用户命令接口                      │
│  just build api test                     │
│  just release prod                       │
└──────────────┬──────────────────────────┘
               │
┌──────────────▼──────────────────────────┐
│          Justfile（流程编排）             │
│  - 参数验证                               │
│  - 命令组合                               │
│  - 错误处理                               │
└──────────────┬──────────────────────────┘
               │
┌──────────────▼──────────────────────────┐
│       脚本层（业务逻辑）                   │
│  - service_hash.sh                       │
│  - update_service_tag.sh                 │
│  - get_git_version.sh                    │
└──────────────┬──────────────────────────┘
               │
┌──────────────▼──────────────────────────┐
│       数据层（状态存储）                   │
│  - .service-tags.json                    │
│  - .tags/                                │
│  - version.json（兼容旧系统）             │
└─────────────────────────────────────────┘
```

### 版本管理架构

版本管理系统采用双层版本号设计：

- **Git 版本号（x.x.x）**：由 Git tag 控制，人工管理，代表整体项目版本
- **服务版本号（n）**：由内容 hash 自动管理，仅在服务内容变化时递增

最终 Docker 镜像标签格式：`{git-version}-{env}-{service-tag}`

示例：`1.4.0-prod-7` 表示项目版本 1.4.0，生产环境，API 服务第 7 次变更


## 组件和接口

### 1. Justfile 主配置文件

Justfile 是用户交互的主要入口，定义所有可执行的命令（recipes）。

**核心变量：**
```just
# 镜像仓库配置
api_repo := "yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-api"
h5_repo := "yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-h5"
admin_repo := "yunizeni-registry.cn-shenzhen.cr.aliyuncs.com/yunizeni/yuni-magicbook-admin"

# 环境到 API URL 的映射
api_url_test := "https://book-api.inner.inspirai.store"
api_url_uat := "https://book-api.uat.inspirai.store"
api_url_prod := "https://book-api.prod.inspirai.store"
```

**核心 recipes：**
- `help`：显示所有可用命令
- `get-version`：获取 Git 版本号
- `service-tag SERVICE`：计算并更新服务版本号
- `build SERVICE ENV`：构建服务的 Docker 镜像
- `build-all ENV`：构建所有服务
- `push SERVICE ENV`：推送镜像到远程仓库
- `release ENV`：一键发布流程

### 2. 版本管理脚本

#### scripts/get_git_version.sh

**功能：** 从 Git tag 获取当前项目版本号

**接口：**
```bash
./scripts/get_git_version.sh
# 输出：1.4.0
```

**实现逻辑：**
- 使用 `git describe --tags --abbrev=0` 获取最近的 tag
- 如果没有 tag，返回 "0.0.0"
- 去除 "v" 前缀（如果存在）

#### scripts/service_hash.sh

**功能：** 计算服务目录的内容 hash

**接口：**
```bash
./scripts/service_hash.sh api
# 输出：a3f5c8d9e2b1...
```

**实现逻辑：**
- 使用 `git ls-tree -r HEAD services/$SERVICE` 列出服务目录下所有文件的 Git 对象
- 提取所有文件的 hash 值
- 使用 `git hash-object --stdin` 计算总 hash

**覆盖范围：**
- 源代码文件
- Dockerfile
- 构建脚本
- 配置文件
- 资源文件

#### scripts/update_service_tag.sh

**功能：** 更新服务版本号（仅在内容变化时）

**接口：**
```bash
./scripts/update_service_tag.sh api
# 输出：7（版本号）
# 副作用：更新 .service-tags.json 和 .tags/api
```

**实现逻辑：**
1. 调用 `service_hash.sh` 计算当前 hash
2. 从 `.service-tags.json` 读取上次的 hash 和版本号
3. 比较 hash：
   - 如果相同：保持版本号不变
   - 如果不同：版本号 +1，更新 hash
4. 将新版本号写入 `.tags/$SERVICE` 文件
5. 更新 `.service-tags.json`

**数据格式（.service-tags.json）：**
```json
{
  "api": {
    "last_hash": "a3f5c8d9e2b1...",
    "version": 7
  },
  "h5": {
    "last_hash": "b4e6d7f8c3a2...",
    "version": 12
  },
  "admin": {
    "last_hash": "c5f7e8g9d4b3...",
    "version": 9
  }
}
```


### 3. 构建系统

#### Go API 构建

**本地构建（just build-api-local）：**
- 输入：services/api/ 源代码
- 输出：debug/bin/api 二进制文件
- 环境变量：GOOS、GOARCH（可选）

**Docker 镜像构建（just build api ENV）：**
- 输入：services/api/Dockerfile、源代码
- 输出：Docker 镜像，标签格式 `{repo}:{git-version}-{env}-{service-tag}`
- 构建上下文：项目根目录
- 多阶段构建：builder（编译）+ runtime（运行）

#### 前端构建（H5 和 Admin）

**本地构建（just build-h5-local / just build-admin-local）：**
- 输入：services/h5/ 或 services/admin/ 源代码
- 输出：services/h5/dist 或 services/admin/dist
- 使用 yarn workspace 构建

**Docker 镜像构建（just build h5 ENV / just build admin ENV）：**
- 输入：services/h5/Dockerfile 或 services/admin/Dockerfile、源代码
- 输出：Docker 镜像，标签格式 `{repo}:{git-version}-{env}-{service-tag}`
- 构建参数：VITE_API_URL（根据环境自动设置）
- 构建上下文：项目根目录
- 多阶段构建：builder（编译）+ runtime（nginx）

**API URL 映射：**
```
test  → https://book-api.inner.inspirai.store
uat   → https://book-api.uat.inspirai.store
prod  → https://book-api.prod.inspirai.store
```

### 4. 部署系统

#### Helm 部署

**部署命令（just deploy ENV）：**
- 输入：helm/magic-book/ Chart、config/helm/values-{ENV}.yaml
- 输出：Kubernetes 资源（Deployment、Service、Ingress 等）
- 环境：test（yuni-ai-test）、uat（yuni-ai-uat）、prod（yuni-ai-prod）

**部署流程：**
1. 验证 Helm Chart（helm lint）
2. 渲染模板（helm template，可选）
3. 执行部署（helm upgrade --install）
4. 等待 Pod 就绪
5. 显示部署状态

#### 镜像推送

**推送命令（just push SERVICE ENV）：**
- 输入：本地 Docker 镜像
- 输出：远程仓库镜像
- 优化：推送前检查远程是否已存在（避免重复推送）

**推送逻辑：**
```bash
# 检查远程镜像是否存在
if docker manifest inspect $IMAGE_TAG >/dev/null 2>&1; then
  echo "镜像已存在，跳过推送"
else
  docker push $IMAGE_TAG
fi
```

### 5. 开发环境

#### 开发服务器

**Go API 开发服务器（just dev-api）：**
- 命令：`cd services/api && go run cmd/api/main.go`
- 环境变量：MYSQL_DSN、REDIS_ADDR、MINIO_ENDPOINT 等
- 默认值：从 .env 文件或硬编码默认值读取

**前端开发服务器（just dev-h5 / just dev-admin）：**
- 命令：`cd services/h5 && yarn dev` 或 `cd services/admin && yarn dev`
- 自动热重载
- 支持局域网访问

#### Docker Compose 本地环境

**启动命令（just up-local）：**
- 配置文件：deployments/local/docker-compose.yml
- 服务：MySQL、Redis、MinIO 等基础设施
- 数据持久化：使用 Docker volumes

**停止命令（just down-local）：**
- 停止所有容器
- 可选：删除 volumes（清理数据）


## 数据模型

### .service-tags.json

存储每个服务的版本状态。

**结构：**
```json
{
  "api": {
    "last_hash": "string",  // 上次构建时的内容 hash
    "version": number       // 当前版本号（自增）
  },
  "h5": {
    "last_hash": "string",
    "version": number
  },
  "admin": {
    "last_hash": "string",
    "version": number
  }
}
```

**更新时机：**
- 执行 `just service-tag SERVICE` 时
- 执行 `just build SERVICE ENV` 时（自动调用 service-tag）
- CI/CD 构建时

**Git 管理：**
- 应该提交到 Git 仓库
- 在 CI/CD 中自动更新并提交

### .tags/ 目录

临时存储每个服务的当前版本号，用于构建过程中的快速读取。

**文件：**
- `.tags/api`：包含 API 服务的版本号（纯数字）
- `.tags/h5`：包含 H5 服务的版本号
- `.tags/admin`：包含 Admin 服务的版本号

**特点：**
- 不应提交到 Git（添加到 .gitignore）
- 每次构建时自动生成
- 用于 Justfile 中的变量替换

### version.json（兼容旧系统）

保留现有的 version.json 文件以兼容旧的 Makefile 系统。

**结构：**
```json
{
  "version": "1.4.0",
  "api": {
    "test": 5,
    "uat": 3,
    "prod": 7
  },
  "h5": {
    "test": 10,
    "uat": 8,
    "prod": 12
  },
  "admin": {
    "test": 7,
    "uat": 6,
    "prod": 9
  }
}
```

**迁移策略：**
- 初期：同时维护 version.json 和 .service-tags.json
- 中期：逐步迁移到 .service-tags.json
- 后期：废弃 version.json

### 环境配置

**Helm values 文件：**
- `config/helm/values-test.yaml`
- `config/helm/values-uat.yaml`
- `config/helm/values-prod.yaml`

**Docker Compose 配置：**
- `deployments/local/docker-compose.yml`

**环境变量文件（可选）：**
- `.env`：本地开发环境变量
- `.env.test`：测试环境变量
- `.env.uat`：UAT 环境变量
- `.env.prod`：生产环境变量


## 正确性属性

正确性属性是关于系统行为的形式化陈述，应该在所有有效执行中保持为真。这些属性作为人类可读规范和机器可验证正确性保证之间的桥梁。

### 属性 1：服务内容 Hash 一致性

*对于任何*服务目录，如果目录内容（包括源码、Dockerfile、构建脚本、资源文件）没有变化，那么 `service_hash.sh` 计算的 hash 值应该保持不变。

**验证：需求 13.4**

### 属性 2：服务版本号幂等性

*对于任何*服务，如果连续多次执行 `just service-tag SERVICE` 而服务内容没有变化，那么服务版本号应该保持不变（幂等性）。

**验证：需求 13.5**

### 属性 3：服务版本号单调递增

*对于任何*服务，如果服务内容发生变化，那么执行 `just service-tag SERVICE` 后的版本号应该严格大于之前的版本号。

**验证：需求 13.6**

### 属性 4：Docker 镜像标签格式一致性

*对于任何*服务（api、h5、admin）和任何环境（test、uat、prod），构建的 Docker 镜像标签应该严格遵循格式 `{git-version}-{env}-{service-tag}`，其中：
- git-version 是有效的语义化版本号（x.y.z）
- env 是有效的环境名称
- service-tag 是正整数

**验证：需求 3.3, 5.5, 7.5, 13.7**

### 属性 5：环境变量配置传播

*对于任何*支持环境变量配置的命令（如 build-api-local、dev-api），如果设置了有效的环境变量（如 GOOS、GOARCH、MYSQL_DSN），那么这些配置应该正确传播到底层工具（go build、应用程序）。

**验证：需求 2.2, 10.4**

### 属性 6：构建失败快速失败

*对于任何*批量构建命令（build-all、image-all），如果任何一个服务的构建失败，那么：
1. 命令应该立即停止（不继续构建后续服务）
2. 返回非零退出码
3. 显示清晰的错误信息

**验证：需求 8.3, 9.4**

### 属性 7：构建产物路径一致性

*对于任何*构建命令：
- `just build-api-local` 应该输出到 `debug/bin/api`
- `just build-h5-local` 应该输出到 `services/h5/dist`
- `just build-admin-local` 应该输出到 `services/admin/dist`

并且输出目录应该在构建前自动创建（如果不存在）。

**验证：需求 2.1, 2.5, 4.3, 6.3**

### 属性 8：版本状态持久化

*对于任何*服务，执行 `just service-tag SERVICE` 后：
1. `.service-tags.json` 文件应该包含该服务的最新 hash 和版本号
2. `.tags/SERVICE` 文件应该包含该服务的版本号（纯数字）
3. 两个文件中的版本号应该一致

**验证：需求 13.3, 13.1.6**

### 属性 9：Git 版本号格式有效性

*对于任何*时刻，`just get-version` 返回的版本号应该：
1. 符合语义化版本格式（x.y.z，其中 x、y、z 是非负整数）
2. 如果存在 Git tag，应该匹配最近的 tag（去除 v 前缀）
3. 如果不存在 Git tag，应该返回 "0.0.0"

**验证：需求 13.1, 13.1.7**

### 属性 10：API URL 环境映射正确性

*对于任何*前端服务（h5、admin）的 Docker 镜像构建，VITE_API_URL 构建参数应该根据环境正确映射：
- test → https://book-api.inner.inspirai.store
- uat → https://book-api.uat.inspirai.store
- prod → https://book-api.prod.inspirai.store

**验证：需求 5.4, 7.4**


## 错误处理

### 1. 命令参数验证

**策略：** 在 Justfile 中进行早期参数验证，提供清晰的错误消息。

**实现：**
```just
# 验证环境参数
_validate-env env:
  #!/usr/bin/env bash
  if [[ ! "{{env}}" =~ ^(test|uat|prod)$ ]]; then
    echo "错误：无效的环境 '{{env}}'，必须是 test、uat 或 prod"
    exit 1
  fi

# 验证服务参数
_validate-service service:
  #!/usr/bin/env bash
  if [[ ! "{{service}}" =~ ^(api|h5|admin)$ ]]; then
    echo "错误：无效的服务 '{{service}}'，必须是 api、h5 或 admin"
    exit 1
  fi
```

### 2. 依赖检查

**策略：** 在执行关键操作前检查必要的工具是否已安装。

**检查项：**
- Docker：构建镜像前检查
- Git：版本管理前检查
- jq：JSON 处理前检查
- yarn：前端构建前检查
- go：Go 构建前检查
- kubectl：K8s 操作前检查
- helm：Helm 操作前检查

**实现：**
```just
# 检查工具是否安装
_check-tool tool:
  #!/usr/bin/env bash
  if ! command -v {{tool}} &> /dev/null; then
    echo "错误：未找到 {{tool}}，请先安装"
    exit 1
  fi
```

### 3. 文件和目录检查

**策略：** 在操作文件前检查其存在性和权限。

**检查项：**
- Dockerfile 存在性
- 源代码目录存在性
- 配置文件存在性
- 输出目录可写性

**实现：**
```just
# 检查文件是否存在
_check-file file:
  #!/usr/bin/env bash
  if [[ ! -f "{{file}}" ]]; then
    echo "错误：文件不存在 '{{file}}'"
    exit 1
  fi
```

### 4. Git 状态检查

**策略：** 在版本管理操作前检查 Git 仓库状态。

**检查项：**
- 是否在 Git 仓库中
- 是否有未提交的更改（可选警告）
- 是否有 Git tag（版本号获取）

**实现：**
```just
# 检查是否在 Git 仓库中
_check-git:
  #!/usr/bin/env bash
  if ! git rev-parse --git-dir > /dev/null 2>&1; then
    echo "错误：不在 Git 仓库中"
    exit 1
  fi
```

### 5. Docker 镜像检查

**策略：** 在推送镜像前检查镜像是否存在。

**实现：**
```just
# 检查 Docker 镜像是否存在
_check-image image:
  #!/usr/bin/env bash
  if ! docker image inspect "{{image}}" &> /dev/null; then
    echo "错误：镜像不存在 '{{image}}'，请先构建"
    exit 1
  fi
```

### 6. 构建失败处理

**策略：** 捕获构建错误，提供有用的调试信息。

**处理方式：**
- 保留构建日志
- 显示最后几行错误信息
- 提供重试建议
- 返回非零退出码

### 7. 网络错误处理

**策略：** 处理镜像推送和 K8s 部署中的网络错误。

**处理方式：**
- 设置合理的超时时间
- 提供重试机制（可选）
- 显示清晰的错误消息
- 检查网络连接和认证状态

### 8. 版本冲突处理

**策略：** 处理并发构建导致的版本冲突。

**场景：**
- 多个开发者同时构建
- CI/CD 并发执行

**处理方式：**
- 使用文件锁（可选）
- Git pull --rebase 重试机制
- 显示冲突警告
- 提供手动解决指导


## 测试策略

### 测试方法

本项目采用双重测试方法：

1. **单元测试**：验证特定示例、边缘情况和错误条件
2. **属性测试**：验证通用属性在所有输入下都成立

两种测试方法是互补的，共同提供全面的测试覆盖。

### 单元测试

单元测试专注于：
- 特定示例，展示正确行为
- 组件之间的集成点
- 边缘情况和错误条件

**测试框架：** Bash 测试框架（如 bats-core）

**测试范围：**

1. **脚本功能测试**
   - `get_git_version.sh`：测试有/无 Git tag 的情况
   - `service_hash.sh`：测试 hash 计算的一致性
   - `update_service_tag.sh`：测试版本递增逻辑

2. **Justfile 命令测试**
   - 测试每个 recipe 的基本功能
   - 测试参数验证
   - 测试错误处理

3. **集成测试**
   - 测试完整的构建流程
   - 测试发布流程
   - 测试部署流程

**示例测试用例：**

```bash
# 测试 get_git_version.sh
@test "get_git_version returns 0.0.0 when no tags exist" {
  # 创建临时 Git 仓库
  git init temp_repo
  cd temp_repo
  
  # 执行脚本
  result=$(../scripts/get_git_version.sh)
  
  # 验证结果
  [ "$result" = "0.0.0" ]
}

@test "get_git_version returns latest tag" {
  # 创建 Git tag
  git tag v1.2.3
  
  # 执行脚本
  result=$(./scripts/get_git_version.sh)
  
  # 验证结果
  [ "$result" = "1.2.3" ]
}
```

### 属性测试

属性测试专注于：
- 通用属性，应该对所有输入都成立
- 通过随机化实现全面的输入覆盖

**测试框架：** 自定义 Bash 脚本 + 随机输入生成

**测试配置：**
- 每个属性测试至少运行 100 次迭代
- 每个测试必须引用其设计文档中的属性
- 标签格式：**Feature: just-migration, Property {number}: {property_text}**

**属性测试实现：**

```bash
# 属性 2：服务版本号幂等性
# Feature: just-migration, Property 2: 服务版本号幂等性
@test "service version is idempotent when content unchanged" {
  for i in {1..100}; do
    # 执行 service-tag 两次
    version1=$(just service-tag api)
    version2=$(just service-tag api)
    
    # 验证版本号相同
    [ "$version1" = "$version2" ]
  done
}

# 属性 3：服务版本号单调递增
# Feature: just-migration, Property 3: 服务版本号单调递增
@test "service version increments when content changes" {
  for i in {1..100}; do
    # 获取当前版本
    version1=$(just service-tag api)
    
    # 修改服务内容（添加随机注释）
    echo "# Random comment $RANDOM" >> services/api/cmd/api/main.go
    
    # 获取新版本
    version2=$(just service-tag api)
    
    # 验证版本号递增
    [ "$version2" -gt "$version1" ]
    
    # 恢复更改
    git checkout services/api/cmd/api/main.go
  done
}

# 属性 4：Docker 镜像标签格式一致性
# Feature: just-migration, Property 4: Docker 镜像标签格式一致性
@test "docker image tag format is consistent" {
  services=("api" "h5" "admin")
  envs=("test" "uat" "prod")
  
  for service in "${services[@]}"; do
    for env in "${envs[@]}"; do
      # 构建镜像
      just build "$service" "$env"
      
      # 获取镜像标签
      tag=$(docker images --format "{{.Tag}}" | head -1)
      
      # 验证标签格式：x.y.z-env-n
      [[ "$tag" =~ ^[0-9]+\.[0-9]+\.[0-9]+-$env-[0-9]+$ ]]
    done
  done
}
```

### 测试环境

**本地测试环境：**
- 干净的 Git 仓库
- 已安装所有必要工具
- 隔离的 Docker 环境

**CI/CD 测试环境：**
- GitHub Actions
- 每次 PR 自动运行测试
- 每次 tag 推送运行完整测试套件

### 测试覆盖目标

- **脚本覆盖率**：> 80%
- **关键路径覆盖率**：100%（构建、版本管理、部署）
- **属性测试覆盖率**：所有正确性属性都有对应的测试

### 测试执行

**本地执行：**
```bash
# 运行所有测试
just test

# 运行单元测试
just test-unit

# 运行属性测试
just test-property

# 运行特定测试
just test-script get_git_version
```

**CI/CD 执行：**
- PR 触发：运行快速测试（单元测试 + 关键属性测试）
- Tag 触发：运行完整测试套件
- 定时执行：每日运行完整测试套件

