export interface WeatherInfo {
  city: string;
  temperature: string;
  weather: string;
  icon: string;
  humidity?: string;
  windSpeed?: string;
}

// 天气图标映射
const weatherIcons: Record<string, string> = {
  晴: 'pi-sun',
  多云: 'pi-cloud',
  阴: 'pi-cloud',
  雨: 'pi-cloud-rain',
  雪: 'pi-snowflake',
  雷: 'pi-bolt',
  雾: 'pi-cloud',
  霾: 'pi-cloud',
};

function getWeatherIcon(weather: string): string {
  for (const [key, icon] of Object.entries(weatherIcons)) {
    if (weather.includes(key)) {
      return icon;
    }
  }
  return 'pi-cloud';
}

export async function fetchWeather(city: string = '北京'): Promise<WeatherInfo> {
  try {
    // 使用高德天气API (免费)
    // 注意: 实际使用需要申请API Key,这里使用模拟数据
    // const response = await fetch(`https://restapi.amap.com/v3/weather/weatherInfo?city=${encodeURIComponent(city)}&key=YOUR_KEY`);
    
    // 模拟天气数据
    const mockWeatherData: Record<string, WeatherInfo> = {
      北京: {
        city: '北京',
        temperature: '22°C',
        weather: '晴',
        icon: 'pi-sun',
        humidity: '45%',
        windSpeed: '3级',
      },
      上海: {
        city: '上海',
        temperature: '25°C',
        weather: '多云',
        icon: 'pi-cloud',
        humidity: '68%',
        windSpeed: '2级',
      },
      广州: {
        city: '广州',
        temperature: '28°C',
        weather: '晴',
        icon: 'pi-sun',
        humidity: '72%',
        windSpeed: '2级',
      },
      深圳: {
        city: '深圳',
        temperature: '27°C',
        weather: '多云',
        icon: 'pi-cloud',
        humidity: '70%',
        windSpeed: '3级',
      },
      成都: {
        city: '成都',
        temperature: '20°C',
        weather: '阴',
        icon: 'pi-cloud',
        humidity: '80%',
        windSpeed: '1级',
      },
      杭州: {
        city: '杭州',
        temperature: '24°C',
        weather: '晴',
        icon: 'pi-sun',
        humidity: '55%',
        windSpeed: '2级',
      },
    };

    // 返回模拟数据
    const weatherInfo = mockWeatherData[city] || mockWeatherData['北京']!;
    
    // 添加随机温度变化 (-2 到 +2 度)
    const baseTemp = parseInt(weatherInfo.temperature);
    const randomOffset = Math.floor(Math.random() * 5) - 2;
    const currentTemp = baseTemp + randomOffset;
    
    return {
      city: weatherInfo.city,
      weather: weatherInfo.weather,
      humidity: weatherInfo.humidity,
      windSpeed: weatherInfo.windSpeed,
      temperature: `${currentTemp}°C`,
      icon: getWeatherIcon(weatherInfo.weather),
    };
    
  } catch (error) {
    console.warn('[weather]', error);
    return {
      city: city || '未知',
      temperature: '--°C',
      weather: '获取失败',
      icon: 'pi-exclamation-circle',
    };
  }
}
