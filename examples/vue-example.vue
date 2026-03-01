<template>
  <div class="user-profile">
    <h2>{{ userName }}的个人资料</h2>
    
    <div class="info-section">
      <h3>基本信息</h3>
      <p>注册时间: {{ registerDate }}</p>
      <p>用户等级: {{ level }}</p>
    </div>
    
    <div class="action-buttons">
      <button @click="editProfile">编辑资料</button>
      <button @click="changePassword">修改密码</button>
      <button @click="logout">退出登录</button>
    </div>
    
    <div class="notification">
      <p>您有 {{ unreadCount }} 条未读消息</p>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue';

const userName = ref('张三');
const registerDate = ref('2023-01-01');
const level = ref('VIP会员');
const unreadCount = ref(5);

const editProfile = () => {
  console.log('编辑资料');
};

const changePassword = () => {
  alert('功能开发中');
};

const logout = () => {
  if (confirm('确定要退出吗？')) {
    // 退出逻辑
  }
};
</script>
