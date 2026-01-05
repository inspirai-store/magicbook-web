# Implementation Plan

## 任务列表

- [ ] 1. 创建检查脚本基础结构
  - 创建 `scripts/env-check.sh` 文件，添加 shebang 和基础函数框架
  - 实现 `log_info`, `log_success`, `log_error` 输出函数，支持彩色输出
  - 实现参数解析，支持 `ENV` 参数，默认值为 `test`
  - 实现 `print_header` 函数，输出环境名称和检查开始时间
  - _Requirements: 4.1, 4.8, 6.1, 6.5_

- [ ] 2. 实现 Helm values 配置解析
  - 创建 `parse_yaml_config` 函数，使用 grep/awk 解析 values 文件
  - 解析 MySQL DSN（从 secret.mysqlDSN 字段）
  - 解析 Redis 配置（从 configMap.redis.addr 和 db 字段）
  - 解析 MinIO 配置（从 configMap.minio.endpoint, bucket, useSSL 字段）
  - 实现 `hide_secret` 函数，将密码替换为 **** 用于输出
  - _Requirements: 5.1, 5.5, 6.6_

- [ ] 3. 实现 K8s Secret 读取
  - 创建 `get_k8s_secret` 函数，使用 kubectl get secret 读取
  - 从 Secret 中提取 mysql-dsn, redis-password, minio-access-key, minio-secret-key
  - 如果 Secret 不存在，使用 values 文件中的默认值
  - 处理 Secret 值的 base64 解码
  - _Requirements: 5.2, 5.3, 5.4, 5.6_

- [ ] 4. 实现 MySQL 连接检查
  - 创建 `check_mysql` 函数
  - 从 DSN 中解析 host, port, database
  - 尝试方式 A：使用 kubectl exec 在 API Pod 中执行 mysqladmin ping
  - 尝试方式 B：创建临时 Pod 使用 nc 检查端口连通性
  - 设置 5 秒超时，超时则返回失败
  - 输出检查结果（成功/失败）和详细信息
  - 返回检查状态（0=成功，1=失败）
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_

- [ ] 5. 实现 Redis 连接检查
  - 创建 `check_redis` 函数
  - 解析 addr 为 host 和 port
  - 尝试方式 A：使用 kubectl exec 在 API Pod 中执行 redis-cli ping
  - 尝试方式 B：创建临时 Pod 使用 nc 检查端口连通性
  - 设置 3 秒超时，超时则返回失败
  - 输出检查结果和详细信息
  - 返回检查状态
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_

- [ ] 6. 实现 MinIO 连接检查
  - 创建 `check_minio` 函数
  - 解析 endpoint 为 host 和 port
  - 尝试方式 A：使用 curl 检查 MinIO 健康端点（/minio/health/live）
  - 尝试方式 B：创建临时 Pod 使用 nc 检查端口连通性
  - 设置 5 秒超时，超时则返回失败
  - 如果可能，验证指定 bucket 是否存在
  - 输出检查结果和详细信息
  - 返回检查状态
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

- [ ] 7. 实现快速失败机制
  - 创建 `run_checks` 主函数
  - 按顺序执行 MySQL、Redis、MinIO 检查
  - 在每个检查后验证返回状态
  - 如果任一检查失败，立即终止后续检查
  - 记录失败的具体原因
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

- [ ] 8. 实现结果汇总输出
  - 创建 `print_summary` 函数
  - 统计成功和失败的检查数量
  - 如果全部成功，输出绿色 "所有检查通过 ✓"
  - 如果有失败，输出红色 "检查失败 ✗" 和汇总信息
  - 对失败的检查输出排查建议
  - 设置脚本退出码（0=成功，1=失败）
  - _Requirements: 6.2, 6.3, 6.4, 4.7_

- [ ] 9. 集成到 Makefile
  - 在 Makefile 中添加 `env-check` 到 `.PHONY` 声明
  - 创建 `env-check:` 目标，调用 `scripts/env-check.sh`
  - 传递 `$(ENV)` 参数，默认值为 `test`
  - 在 `help` 目标中添加 env-check 命令说明
  - 格式：`  env-check ENV    - 环境中间件校验`
  - _Requirements: 4.5, 4.6, 4.8_

- [ ] 10. 添加测试用例
  - 创建 `scripts/env-check-test.sh` 测试脚本
  - 测试场景 1：所有中间件正常，验证全部通过
  - 测试场景 2：MySQL 连接失败，验证快速失败
  - 测试场景 3：Redis 连接失败，验证错误信息
  - 测试场景 4：配置文件不存在，验证错误处理
  - 使用 Mock 或真实环境进行测试
  - 验证输出格式和退出码正确
  - _Requirements: 1.1-7.5 (覆盖所有核心功能)_

- [ ] 11. 更新文档
  - 在 `docs/helm-quickref.md` 或相关文档中添加 env-check 使用说明
  - 说明命令格式：`make env-check ENV=test`
  - 说明输出结果的含义
  - 添加常见问题的排查步骤
  - _Requirements: 6.4_
