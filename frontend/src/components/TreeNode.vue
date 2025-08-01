<template>
  <li class="tree-node">
    <div class="node-content" @click="handleClick">
      <!-- 展开/折叠图标（仅目录显示） -->
      <span
        class="expand-icon"
        @click.stop="handleExpand"
        v-if="node.isDirectory"
      >
        {{ node.isExpanded ? "▼" : "►" }}
      </span>
      <!-- 选中状态图标 -->
      <span class="check-icon" v-if="isChecked">✓</span>
      <span :class="node.isDirectory ? 'dir-name' : 'file-name'">
        {{ node.name }}
      </span>
      <span v-if="!node.isDirectory && isSensitive" class="sensitive-badge">
        敏感
      </span>
    </div>
    <!-- 递归渲染子节点（支持多层展开） -->
    <ul
      v-if="
        node.isDirectory &&
        node.isExpanded &&
        node.children &&
        node.children.length
      "
    >
      <TreeNode
        v-for="child in node.children"
        :key="child.path"
        :node="child"
        :sensitive-keywords="sensitiveKeywords"
        :checked-keys="checkedKeys"
        @node-expand-request="$emit('node-expand-request', $event)"
        @check="$emit('check', $event)"
      />
    </ul>
  </li>
</template>

<script lang="ts">
import { defineComponent, computed } from "vue";

export default defineComponent({
  name: "TreeNode",
  props: {
    node: {
      type: Object,
      required: true,
      default: () => ({
        name: "",
        path: "",
        isDirectory: false,
        isExpanded: false,
        children: [],
        childrenLoaded: false,
        isSensitive: false,
      }),
    },
    sensitiveKeywords: {
      type: String,
      default: "",
    },
    checkedKeys: {
      type: Array,
      default: () => [],
    },
  },
  emits: ["node-expand-request", "check"],
  setup(props, { emit }) {
    // 检查是否为敏感文件
    const isSensitive = computed(() => {
      if (!props.sensitiveKeywords || props.node.isDirectory) return false;
      return props.sensitiveKeywords
        .split("|")
        .some((kw) => kw.trim() && props.node.name.includes(kw.trim()));
    });

    // 判断当前节点是否被选中
    const isChecked = computed(() => {
      return props.checkedKeys.includes(props.node.path);
    });

    // 点击节点触发选择
    const handleClick = () => {
      emit("check", props.node, true); // 传递节点和选中状态
    };

    // 处理目录展开/折叠（支持多层）
    const handleExpand = () => {
      if (!props.node.isDirectory) return;

      // 未加载子节点时，请求父组件加载
      if (!props.node.childrenLoaded) {
        emit("node-expand-request", props.node);
      } else {
        // 已加载则直接切换展开状态（不影响子节点，支持多层独立控制）
        props.node.isExpanded = !props.node.isExpanded;
      }
    };

    return {
      isSensitive,
      isChecked,
      handleClick,
      handleExpand,
    };
  },
});
</script>

<style scoped>
.tree-node {
  list-style: none;
  margin: 4px 0;
}

.node-content {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 6px;
  cursor: pointer;
  border-radius: 4px;
  transition: background-color 0.2s;
}

.node-content:hover {
  background-color: #f0f7ff;
}

.expand-icon {
  display: inline-block;
  width: 16px;
  text-align: center;
  color: #64748b;
  cursor: pointer;
  user-select: none;
}

.check-icon {
  display: inline-block;
  width: 16px;
  height: 16px;
  text-align: center;
  color: #3b82f6;
  font-weight: bold;
}

.dir-name {
  color: #1890ff;
  font-weight: 500;
}

.file-name {
  color: #333;
}

.sensitive-badge {
  margin-left: 8px;
  padding: 2px 6px;
  background-color: #f5222d;
  color: white;
  font-size: 12px;
  border-radius: 3px;
}

/* 子节点缩进（多层目录视觉区分） */
.tree-node ul {
  padding-left: 24px;
  margin: 2px 0;
  border-left: 1px dashed #e2e8f0;
}
</style>
