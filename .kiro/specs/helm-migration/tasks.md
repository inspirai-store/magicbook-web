# Implementation Plan

## 任务列表

### Phase 1: Helm Chart 基础结构

- [ ] 1. 创建 Helm Chart 目录结构和基础文件

  - 在项目根目录创建 `helm/magic-book/` 目录
  - 创建 `Chart.yaml` 文件，定义 Chart 元信息（名称、版本、描述）
  - 创建 `templates/` 目录和 `_helpers.tpl` 辅助函数文件
  - 创建 `templates/NOTES.txt` 文件用于安装后提示
  - _Requirements: 1.1, 1.2, 1.3_

### Phase 2: Values 配置文件

- [ ] 2. 创建默认 values.yaml 配置文件

  - 创建 `values.yaml`，包含所有配置项的默认值
  - 定义 global、image、replicas、services、ingress、configMap、secret 等顶层配置
  - 定义 resources、livenessProbe、readinessProbe 配置
  - 定义 migration、hpa 可选功能配置
  - _Requirements: 2.1, 2.2, 2.3_

- [ ] 3. 创建多环境 values 文件

  - 创建 `values-dev.yaml`，覆盖 dev 环境特定配置（namespace、镜像、redis/minio 地址、域名等）
  - 创建 `values-staging.yaml`，覆盖 staging 环境配置
  - 创建 `values-prod.yaml`，覆盖 prod 环境配置（启用 HPA、更多副本）
  - _Requirements: 2.1, 2.2_

### Phase 3: 模板辅助函数

- [ ] 4. 实现 _helpers.tpl 模板辅助函数

  - 定义 `magic-book.name` 函数返回 Chart 名称
  - 定义 `magic-book.fullname` 函数生成完整资源名称（带 Release 前缀）
  - 定义 `magic-book.serviceName` 函数生成服务特定名称
  - 定义 `magic-book.labels` 和 `magic-book.selectorLabels` 函数生成标准标签
  - _Requirements: 3.1, 9.2_

### Phase 4: ConfigMap 和 Secret

- [ ] 5. 实现 ConfigMap 模板

  - 创建 `templates/configmap.yaml`
  - 从 values.configMap 读取配置并渲染为 ConfigMap 数据
  - 包含 redis-addr、redis-db、minio-endpoint、minio-bucket、minio-use-ssl
  - _Requirements: 4.1, 4.2_

- [ ] 6. 实现 Secret 模板

  - 创建 `templates/secret.yaml`
  - 根据 `secret.create` 开关决定是否创建 Secret
  - 从 values.secret 读取敏感信息并渲染为 Secret
  - 包含 mysql-dsn、redis-password、jwt-secret、minio-access-key、minio-secret-key、gemini-api-key
  - _Requirements: 4.1, 4.2, 4.3_

### Phase 5: Deployment 模板

- [ ] 7. 实现 Deployment 模板（三服务通用）

  - 创建 `templates/deployment.yaml`
  - 使用 `range` 循环遍历 services 配置生成三个 Deployment（api、h5、admin）
  - 从 values.image、values.replicas、values.resources 读取配置
  - 为 API 服务配置环境变量（从 ConfigMap 和 Secret 引用）
  - 配置 livenessProbe 和 readinessProbe
  - 配置 imagePullSecrets（从 global.imagePullSecrets）
  - _Requirements: 3.1, 3.2, 3.3, 7.1, 7.2, 7.3, 8.1, 8.2, 9.2_

### Phase 6: Service 模板

- [ ] 8. 实现 Service 模板（三服务通用）

  - 创建 `templates/service.yaml`
  - 使用 `range` 循环遍历 services 配置生成三个 Service
  - 配置 ClusterIP 类型和端口映射
  - _Requirements: 5.1_

### Phase 7: Ingress 模板

- [ ] 9. 实现 Ingress 模板

  - 创建 `templates/ingress.yaml`
  - 根据 `ingress.enabled` 开关决定是否创建 Ingress
  - 配置 ingressClassName（支持 Traefik）
  - 配置 annotations（如 traefik.entrypoints）
  - 为 api、h5、admin 三个服务配置不同的 host 规则
  - 支持 TLS 配置（可选）
  - _Requirements: 5.1, 5.2, 5.3_

### Phase 8: Migration Job

- [ ] 10. 实现 Migration Job 模板

  - 创建 `templates/migration-job.yaml`
  - 根据 `migration.enabled` 开关决定是否创建 Job
  - 配置 Helm Hook 注解（pre-install, pre-upgrade），确保在 Deployment 之前执行
  - 配置 hook-weight: -5（确保优先级高于其他资源）
  - 配置 hook-delete-policy: before-hook-creation,hook-succeeded（成功后自动清理，下次部署前删除旧 Job）
  - 使用 API 镜像执行 `/app/api --migrate` 命令
  - 从 ConfigMap 和 Secret 引用完整环境变量（MYSQL_DSN, REDIS_ADDR, REDIS_PASSWORD, REDIS_DB, JWT_SECRET, MINIO_*, GEMINI_API_KEY）
  - 配置 ttlSecondsAfterFinished: 300（5 分钟后自动删除）
  - 配置 backoffLimit: 3（失败最多重试 3 次）
  - 配置 restartPolicy: Never
  - 添加资源限制（避免占用过多资源）
  - _Requirements: 6.1, 6.2, 6.3_

- [ ] 11. 实现 Init Job 模板（可选，一次性中间件初始化）

  - 创建 `templates/init-job.yaml`
  - 根据 `init.enabled` 开关决定是否创建 Job（默认 false，仅在首次部署时手动启用）
  - 配置 Helm Hook 注解（pre-install），仅在首次安装时执行
  - 配置 hook-delete-policy: hook-succeeded（成功后删除）
  - 使用 MinIO 客户端镜像（mc:latest）创建 bucket
  - 通过 ConfigMap 挂载初始化脚本
  - 配置 ttlSecondsAfterFinished: 3600
  - 配置 backoffLimit: 1（初始化失败不重试，需要人工检查）
  - _Requirements: 6.1, 6.2_

### Phase 9: HPA 模板（可选）

- [ ] 12. 实现 HPA 模板

  - 创建 `templates/hpa.yaml`
  - 根据 `hpa.enabled` 和 `hpa.api` 配置决定是否创建 HPA
  - 为 API 服务配置 HorizontalPodAutoscaler
  - 配置 minReplicas、maxReplicas、目标 CPU/内存使用率
  - _Requirements: 10.1, 10.2, 10.3_

### Phase 10: 部署脚本集成

- [ ] 13. 修改 k8s-deploy.sh 支持 Helm

  - 修改 `scripts/k8s-deploy.sh`，替换 kustomize 命令为 helm 命令
  - 修改 apply 命令：使用 `helm upgrade --install` 替代 `kubectl apply`
  - 修改 validate 命令：使用 `helm lint` 和 `helm template --dry-run`
  - 修改 status 命令：使用 `helm status` 和 `helm list`
  - 添加 migrate-logs 命令：查看最后一次 migration Job 的日志
  - 保持环境变量传递（API_TAG、H5_TAG、ADMIN_TAG）
  - _Requirements: 11.1, 11.2, 11.3_

- [ ] 14. 修改 k8s-deploy.sh 移除 Kustomize 特定逻辑

  - 移除 kustomize edit set image 命令（改用 helm --set）
  - 移除 YAML 拆分逻辑（Helm Hook 自动处理 Job 顺序）
  - 移除 kubectl set image 命令（helm upgrade 自动处理）
  - 移除 kubectl wait job 命令（Helm Hook 自动等待）
  - 简化部署流程，使用 Helm 原生功能
  - _Requirements: 11.1, 11.2_

- [ ] 15. 修改 Makefile 适配 Helm 部署

  - 更新 `Makefile` 中的 help 说明，提示使用 Helm
  - 确保 apply、status、logs、validate 目标调用修改后的 k8s-deploy.sh
  - 添加 helm-lint 目标：运行 helm lint 检查 Chart
  - 添加 helm-template 目标：渲染模板用于调试
  - 添加 helm-migrate-logs 目标：查看迁移 Job 日志
  - _Requirements: 11.1, 11.3_

### Phase 11: Rollback 和升级支持

- [ ] 16. 添加 Helm Rollback 支持到部署脚本

  - 在 `scripts/k8s-deploy.sh` 添加 rollback 命令
  - 使用 `helm rollback` 实现版本回滚
  - 支持指定回滚版本号
  - _Requirements: 12.1, 12.3_

- [ ] 17. 添加 Helm History 查询功能

  - 在 `scripts/k8s-deploy.sh` 添加 history 命令
  - 使用 `helm history` 显示部署历史
  - 显示版本号、状态、时间等信息
  - _Requirements: 12.1, 12.2_

### Phase 12: 迁移失败处理和调试

- [ ] 18. 实现迁移失败处理机制

  - 在 migration-job 模板中添加详细的错误处理注释
  - 创建 scripts/helm-migrate-fail.sh 脚本：迁移失败时的诊断工具
  - 脚本功能：列出失败的 Job、获取 Pod 日志、显示错误原因
  - 在 NOTES.txt 中添加迁移失败后的处理指引
  - _Requirements: 6.3_

- [ ] 19. 实现迁移日志查看功能

  - 在 `scripts/k8s-deploy.sh` 添加 logs-migrate 命令
  - 使用 `kubectl get jobs` 查找最新的 migration Job
  - 使用 `kubectl logs` 输出 Job 日志
  - 支持指定 namespace 和 release 名称
  - _Requirements: 6.1, 6.2_

### Phase 13: 测试和验证

- [ ] 20. 验证 Helm Chart 渲染

  - 运行 `helm template` 验证所有模板渲染正确
  - 运行 `helm lint` 检查 Chart 语法
  - 使用 `--dry-run --debug` 模式测试部署
  - 验证生成的 YAML 与原有 Kustomize 输出等效
  - 验证 migration-job 的 Helm Hook 注解正确
  - _Requirements: 2.2, 11.1_

- [ ] 21. 本地环境部署测试

  - 使用 kind 或 minikube 创建测试集群
  - 执行 `helm install` 部署到本地环境
  - 验证所有 Pod、Service、Ingress 正常创建
  - 验证 Migration Job 成功执行（检查 Job 状态和日志）
  - 验证 Init Job（启用时）成功执行
  - 测试 `helm upgrade` 更新部署
  - 测试 `helm rollback` 回滚功能
  - 测试迁移失败场景（故意配置错误的数据库，观察 Helm 行为）
  - _Requirements: 6.1, 6.2, 11.1, 12.1_

- [ ] 22. 编写 Chart README 文档

  - 创建 `helm/magic-book/README.md`
  - 说明 Chart 安装方法（helm install）
  - 说明配置项（values.yaml 结构）
  - 说明多环境部署方法
  - 添加 Migration Job 说明（执行时机、失败处理、日志查看）
  - 添加 Init Job 说明（何时启用、一次性执行）
  - 提供常见问题解答
  - _Requirements: 11.1_

### Phase 14: 文档更新

- [ ] 23. 更新项目文档

  - 更新 `docs/deployment.md`，添加 Helm 部署说明
  - 保留 Kustomize 部署文档（标记为 deprecated）
  - 添加 Helm Chart 迁移指南
  - 更新环境变量和配置说明
  - 添加 Migration Job 故障排查指南
  - _Requirements: 11.1_
