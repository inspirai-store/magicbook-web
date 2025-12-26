
import React, { useState } from 'react';
import { BookFormData } from '@yuni-ai/core';

interface BookFormProps {
  onSubmit: (data: BookFormData) => void;
}

const BookForm: React.FC<BookFormProps> = ({ onSubmit }) => {
  const [formData, setFormData] = useState<BookFormData>({
    childName: '',
    age: '5',
    theme: '太空探险',
    interests: '恐龙和冰淇淋',
    artStyle: '水彩风'
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  return (
    <div className="bg-white rounded-3xl shadow-xl p-8 border-4 border-orange-100">
      <h2 className="text-2xl font-bold text-orange-600 mb-6 text-center">开启奇妙之旅！</h2>
      <div className="space-y-4">
        <div>
          <label className="block text-gray-700 font-semibold mb-1">孩子姓名</label>
          <input
            type="text"
            name="childName"
            value={formData.childName}
            onChange={handleChange}
            placeholder="例如：小明"
            className="w-full px-4 py-2 rounded-xl border-2 border-orange-100 focus:border-orange-400 outline-none transition-all"
            required
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-gray-700 font-semibold mb-1">年龄</label>
            <input
              type="number"
              name="age"
              value={formData.age}
              onChange={handleChange}
              min="1"
              max="12"
              className="w-full px-4 py-2 rounded-xl border-2 border-orange-100 focus:border-orange-400 outline-none transition-all"
            />
          </div>
          <div>
            <label className="block text-gray-700 font-semibold mb-1">绘画风格</label>
            <select
              name="artStyle"
              value={formData.artStyle}
              onChange={handleChange}
              className="w-full px-4 py-2 rounded-xl border-2 border-orange-100 focus:border-orange-400 outline-none transition-all"
            >
              <option value="Watercolor">温馨水彩</option>
              <option value="Crayon Sketch">童真蜡笔</option>
              <option value="3D Cartoon">3D 卡通</option>
              <option value="Classic Oil Painting">古典油画</option>
              <option value="Pixel Art">趣味像素</option>
            </select>
          </div>
        </div>
        <div>
          <label className="block text-gray-700 font-semibold mb-1">故事主题</label>
          <input
            type="text"
            name="theme"
            value={formData.theme}
            onChange={handleChange}
            placeholder="例如：一次火星旅行"
            className="w-full px-4 py-2 rounded-xl border-2 border-orange-100 focus:border-orange-400 outline-none transition-all"
          />
        </div>
        <div>
          <label className="block text-gray-700 font-semibold mb-1">兴趣爱好</label>
          <textarea
            name="interests"
            value={formData.interests}
            onChange={handleChange}
            placeholder="例如：喜欢巨龙、小火车、或者爱看科普书"
            className="w-full px-4 py-2 rounded-xl border-2 border-orange-100 focus:border-orange-400 outline-none transition-all h-24"
          />
        </div>
        <button
          onClick={() => onSubmit(formData)}
          disabled={!formData.childName}
          className="w-full bg-orange-500 hover:bg-orange-600 disabled:bg-gray-300 text-white font-bold py-4 rounded-2xl shadow-lg transition-transform active:scale-95 text-lg"
        >
          开始创作故事！ 🪄
        </button>
      </div>
    </div>
  );
};

export default BookForm;
